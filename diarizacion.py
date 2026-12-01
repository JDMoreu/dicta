"""Diarización offline de una pista mono, con modelos descargados bajo demanda.

La selección de pista y la atribución de nombres corresponden al llamador.
Segmentación: pyannote/segmentation-3.0 (MIT); embeddings: NVIDIA
TitaNet-small (CC-BY-4.0, requiere atribución al distribuirlo).
"""

import math
import numbers
import os
from pathlib import Path
import shutil
import sys
import tarfile
import tempfile
import threading
import time
import urllib.request
from contextlib import contextmanager

_SEG_ARCHIVE = "sherpa-onnx-pyannote-segmentation-3-0.tar.bz2"
_SEG_MEMBER = "sherpa-onnx-pyannote-segmentation-3-0/model.int8.onnx"
_EMB_FILE = "nemo_en_titanet_small.onnx"
_RELEASES = "https://github.com/k2-fsa/sherpa-onnx/releases/download"
_DATA_DIR = Path(os.path.dirname(os.path.abspath(sys.executable if getattr(sys, "frozen", False) else __file__)))
_MODELS_DIR = _DATA_DIR / "models"
_DOWNLOAD_LOCK = threading.Lock()


@contextmanager
def _model_lock(target: Path):
    """Coordina hilos y procesos; el SO libera el cerrojo si el proceso muere."""
    with _DOWNLOAD_LOCK:
        lock_path = target.with_name(target.name + ".lock")
        with lock_path.open("a+b") as lock:
            if os.name == "nt":
                import msvcrt
                while True:
                    try:
                        lock.seek(0)
                        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                        break
                    except OSError as exc:
                        if exc.errno not in (13, 36):
                            raise
                        time.sleep(0.1)
            else:
                import fcntl
                fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
            try:
                yield
            finally:
                if os.name == "nt":
                    lock.seek(0)
                    msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
                else:
                    fcntl.flock(lock.fileno(), fcntl.LOCK_UN)


def ensure_diarization_models(models_dir: str) -> tuple[str, str]:
    """Devuelve las rutas locales, descargando solo los modelos que falten.

    Las descargas se publican atómicamente bajo un cerrojo entre procesos;
    del archivo comprimido solo se extrae el modelo cuantizado requerido.
    """
    directory = Path(models_dir)
    directory.mkdir(parents=True, exist_ok=True)
    seg = directory / _SEG_MEMBER
    emb = directory / _EMB_FILE

    def download(url: str, target: Path, member: str | None = None) -> None:
        target.parent.mkdir(parents=True, exist_ok=True)
        with _model_lock(target):
            # Limpia restos de procesos interrumpidos; el cerrojo garantiza que
            # ninguna descarga activa de este modelo utiliza estas carpetas.
            prefix = ".dicta-diarizacion-" + target.name + "-"
            for stale in target.parent.glob(prefix + "*"):
                if stale.is_dir() and not stale.is_symlink():
                    shutil.rmtree(stale)
            if target.is_file() and target.stat().st_size:
                return
            with tempfile.TemporaryDirectory(prefix=prefix, dir=target.parent) as tmpdir:
                _download_locked(url, target, member, Path(tmpdir))

    def _download_locked(url: str, target: Path, member: str | None, tmpdir: Path) -> None:
        downloaded = tmpdir / "download"
        with urllib.request.urlopen(url, timeout=30) as response, downloaded.open("wb") as output:
            expected = response.headers.get("Content-Length")
            received = 0
            while True:
                block = response.read1(64 * 1024)
                if not block:
                    break
                output.write(block)
                received += len(block)
            if expected is not None and received != int(expected):
                raise OSError("Descarga de modelo incompleta")
        staged = downloaded
        if member:
            staged = tmpdir / "model"
            with tarfile.open(downloaded, "r:bz2") as archive:
                item = archive.getmember(member)
                if not item.isfile():
                    raise ValueError("El modelo de segmentación no es un archivo regular")
                source = archive.extractfile(item)
                if source is None:
                    raise ValueError("No se pudo extraer el modelo de segmentación")
                with source, staged.open("wb") as output:
                    shutil.copyfileobj(source, output)
        if staged.stat().st_size == 0:
            raise ValueError("El modelo descargado está vacío")
        os.replace(staged, target)

    download(f"{_RELEASES}/speaker-segmentation-models/{_SEG_ARCHIVE}", seg, _SEG_MEMBER)
    download(f"{_RELEASES}/speaker-recongition-models/{_EMB_FILE}", emb)
    return str(seg), str(emb)


def _resample_16k(samples, sr):
    """Interpolación sinc con ventana Hann y filtro antialias por bloques."""
    import numpy as np

    ratio = 16000 / sr
    cutoff = min(1.0, ratio)
    radius = math.ceil(16 / cutoff)
    count = (len(samples) * 16000 + sr - 1) // sr
    result = np.empty(count, dtype=np.float32)
    offsets = np.arange(-radius + 1, radius + 1)
    for begin in range(0, count, 4096):
        end = min(count, begin + 4096)
        positions = np.arange(begin, end, dtype=np.float64) * sr / 16000
        indices = np.floor(positions).astype(np.int64)[:, None] + offsets
        distance = positions[:, None] - indices
        weights = cutoff * np.sinc(cutoff * distance)
        weights *= np.where(np.abs(distance) < radius,
                            0.5 + 0.5 * np.cos(np.pi * distance / radius), 0)
        weights /= weights.sum(axis=1, keepdims=True)
        valid = (indices >= 0) & (indices < len(samples))
        values = samples[np.clip(indices, 0, len(samples) - 1)]
        result[begin:end] = np.sum(values * weights * valid, axis=1)
    return result


def diarize_samples(samples, sr=16000, n_speakers=None, threshold=0.5, models_dir=None) -> list[dict]:
    """Diariza muestras mono y devuelve turnos ordenados con etiquetas S1, S2..."""
    if n_speakers is not None and (isinstance(n_speakers, bool) or not isinstance(n_speakers, int) or n_speakers < 1):
        raise ValueError("n_speakers debe ser un entero positivo o None")
    if not isinstance(threshold, numbers.Real) or not math.isfinite(threshold) or not 0 <= threshold <= 1:
        raise ValueError("threshold debe estar entre 0 y 1")
    if isinstance(sr, bool) or not isinstance(sr, int) or sr <= 0:
        raise ValueError("sr debe ser un entero positivo")

    import numpy as np
    samples = np.asarray(samples)
    if samples.ndim != 1:
        raise ValueError("Se requiere audio mono")
    if not samples.size:
        return []
    if any(not np.isfinite(samples[i:i + 1_000_000]).all()
           for i in range(0, len(samples), 1_000_000)):
        raise ValueError("El audio contiene muestras no finitas")
    if sr != 16000:
        samples = _resample_16k(samples, sr)
    samples = np.ascontiguousarray(samples, dtype=np.float32)

    import sherpa_onnx

    seg, emb = ensure_diarization_models(str(_MODELS_DIR if models_dir is None else models_dir))
    threads = min(8, os.cpu_count() or 1)
    config = sherpa_onnx.OfflineSpeakerDiarizationConfig(
        segmentation=sherpa_onnx.OfflineSpeakerSegmentationModelConfig(
            pyannote=sherpa_onnx.OfflineSpeakerSegmentationPyannoteModelConfig(model=seg),
            num_threads=threads),
        embedding=sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=emb, num_threads=threads),
        clustering=sherpa_onnx.FastClusteringConfig(
            num_clusters=n_speakers if n_speakers is not None else -1, threshold=threshold),
        min_duration_on=0.3, min_duration_off=0.5)
    if not config.validate():
        raise ValueError("Configuración de diarización inválida")
    diarizer = sherpa_onnx.OfflineSpeakerDiarization(config)
    segments = diarizer.process(samples).sort_by_start_time()
    labels = {}
    turns = []
    for segment in segments:
        if segment.speaker not in labels:
            labels[segment.speaker] = f"S{len(labels) + 1}"
        turns.append({"start": float(segment.start), "end": float(segment.end),
                      "speaker": labels[segment.speaker]})
    return turns


def diarize_track(wav_path: str, n_speakers: int | None = None, threshold: float = 0.5) -> list[dict]:
    """Lee un WAV mono y delega la diarización a diarize_samples."""
    import soundfile as sf

    audio, sample_rate = sf.read(wav_path, dtype="float32", always_2d=True)
    if audio.shape[1] != 1:
        raise ValueError("Se requiere un WAV mono; seleccione el canal antes de llamar")
    return diarize_samples(audio[:, 0], sr=sample_rate, n_speakers=n_speakers,
                           threshold=threshold)
