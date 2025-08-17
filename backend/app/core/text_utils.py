from pathlib import Path
from pypdf import PdfReader
import docx


def extract_text_from_pdf(path: Path) -> str:
    reader = PdfReader(str(path))
    texts: list[str] = []
    for page in reader.pages:
        content = page.extract_text() or ""
        texts.append(content)
    return "\n".join(texts)


def extract_text_from_docx(path: Path) -> str:
    document = docx.Document(str(path))
    return "\n".join(p.text for p in document.paragraphs)


def extract_text_from_txt(path: Path, encoding: str = "utf-8") -> str:
    return path.read_text(encoding=encoding, errors="ignore")


def extract_text(path: Path, mime_type: str | None = None) -> str:
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        return extract_text_from_pdf(path)
    if suffix in {".docx"}:
        return extract_text_from_docx(path)
    if suffix in {".txt", ""}:
        return extract_text_from_txt(path)
    return extract_text_from_txt(path)
