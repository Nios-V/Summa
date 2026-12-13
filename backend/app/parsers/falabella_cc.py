from app.parsers.base import ParsedStatement


class FalabellaCuentaCorrienteParser:
    bank = "Banco Falabella"
    product = "Cuenta corriente"

    def detect(self, data: bytes) -> bool:
        # TODO(tú): ¿qué hay en el PDF que identifique sin dudas una cartola
        # de cuenta corriente de Banco Falabella?
        raise NotImplementedError

    def parse(self, data: bytes) -> ParsedStatement:
        # TODO(tú): convertir el PDF en un ParsedStatement (ver SPEC.md).
        raise NotImplementedError
