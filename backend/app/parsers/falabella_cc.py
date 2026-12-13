import io
import re
from datetime import date, datetime

import pdfplumber

from app.parsers.base import (
    InvalidStatementError,
    MovementType,
    ParsedMovement,
    ParsedStatement,
)

MOVEMENT_HEADERS = ["Fecha", "Oficina", "N° Documento", "Descripción", "Cargo", "Abono", "Saldo"]

ACCOUNT_RE = re.compile(r"Numero de Cuenta\s*:\s*([\d-]+)")
STATEMENT_NUMBER_RE = re.compile(r"Cartola N°\s*:\s*(\d+)")
PERIOD_RE = re.compile(r"Fecha desde\s*:\s*(\d{2}/\d{2}/\d{4})\s*Hasta\s*:\s*(\d{2}/\d{2}/\d{4})")

def parse_amount(text: str) -> int:
    """Convierte un string de cantidad en un entero (CLP)"""
    digits = text.replace("$", "").replace(".", "").strip()
    if not digits.isdigit():
        raise InvalidStatementError(f"Cantidad inválida: {text}")
    return int(digits)

def parse_date(text: str) -> date:
    """Convierte un string de fecha en un objeto date"""
    return datetime.strptime(text, "%d/%m/%Y").date()

def search_or_fail(pattern: re.Pattern[str], text: str, field: str) -> re.Match[str]:
    """Busca un patrón en un texto y lanza InvalidStatementError si no lo encuentra"""
    match = pattern.search(text)
    if match is None:
        raise InvalidStatementError(f"No se encontró {field} en el texto")
    return match

class FalabellaCuentaCorrienteParser:
    bank = "Banco Falabella"
    product = "Cuenta corriente"

    def detect(self, data: bytes) -> bool:
        """Detecta si el PDF corresponde a un estado de cuenta de Falabella CC"""
        try:
            with pdfplumber.open(io.BytesIO(data)) as pdf:
                first = pdf.pages[0].extract_text() or ""
                last = pdf.pages[-1].extract_text() or ""
        except Exception:
            return False
        return (
            "bancofalabella.cl" in last
            and ACCOUNT_RE.search(first) is not None
            and STATEMENT_NUMBER_RE.search(first) is not None
        )

    def parse(self, data: bytes) -> ParsedStatement:
        """Parsea un PDF de estado de cuenta de Falabella CC y devuelve un ParsedStatement"""
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            first = pdf.pages[0]
            header_text = first.extract_text() or ""
            opening,  closing = self._parse_balances(first.extract_tables())
            movements = [
                self._parse_row(row)
                for page in pdf.pages
                for  table in page.extract_tables()
                if table  and table[0] == MOVEMENT_HEADERS
                for row in table[1:]
            ]

            period = search_or_fail(PERIOD_RE, header_text, "el período")
            return ParsedStatement(
                bank = self.bank,
                product = self.product,
                account_number = search_or_fail(ACCOUNT_RE, header_text, "el número de cuenta").group(1),
                statement_number = int(search_or_fail(STATEMENT_NUMBER_RE, header_text, "el número de cartola").group(1)),
                period_start = parse_date(period.group(1)),
                period_end = parse_date(period.group(2)),
                opening_balance = opening,
                closing_balance = closing,
                movements = movements
            )

    def _parse_balances(self, tables: list[list[list[str]]]) -> tuple[int, int]:
        """Extrae el saldo inicial y final de las tablas del PDF"""
        for table in tables:
            if table and table[0][:2] == ["Saldo Inicial", "Saldo Final"]:
                values = table[1]
                return parse_amount(values[0]), parse_amount(values[1])
        raise InvalidStatementError("No se encontraron los saldos inicial y final en las tablas")

    def _parse_row(self, row: list[str]) -> ParsedMovement:
        """Convierte una fila de la tabla de movimientos en un ParsedMovement"""
        if len(row) != 7:
            raise InvalidStatementError(f"Fila de movimiento inválida: {row}")
        fecha, _oficina, _doc, descripcion, cargo, abono, saldo = row
        cargo_amount = parse_amount(cargo)
        abono_amount = parse_amount(abono)

        if cargo_amount > 0 and abono_amount == 0:
            movement_type, amount = MovementType.CARGO, cargo_amount
        elif abono_amount > 0 and cargo_amount == 0:
            movement_type, amount = MovementType.ABONO, abono_amount
        else:
            raise InvalidStatementError(f"Fila de movimiento inválida: {row}")
        return ParsedMovement(
            date = parse_date(fecha),
            description = " ".join(descripcion.split()),
            type = movement_type,
            amount = amount,
            balance = parse_amount(saldo)
        )