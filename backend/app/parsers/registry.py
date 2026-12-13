import io

from pdfminer.pdfdocument import PDFDocument, PDFPasswordIncorrect
from pdfminer.pdfparser import PDFParser

from app.parsers.base import (
    EncryptedPdfError,
    StatementParser,
    UnsupportedStatementError,
)
from app.parsers.falabella_cc import FalabellaCuentaCorrienteParser

PARSERS: list[StatementParser] = [
    FalabellaCuentaCorrienteParser(),
]


def requires_password(data: bytes) -> bool:
    if not data.startswith(b"%PDF"):
        return False
    try:
        PDFDocument(PDFParser(io.BytesIO(data)))
    except PDFPasswordIncorrect:
        return True
    except Exception:
        # Un PDF dañado no es un PDF con clave: que lo rechace la detección de banco.
        return False
    return False


def find_parser(data: bytes) -> StatementParser:
    if requires_password(data):
        raise EncryptedPdfError("Este PDF está protegido con clave. Súbelo desbloqueado.")
    for parser in PARSERS:
        if parser.detect(data):
            return parser
    raise UnsupportedStatementError("Banco o formato de cartola no soportado.")
