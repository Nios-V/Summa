from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://summa:summa@localhost:5432/summa"


settings = Settings()
