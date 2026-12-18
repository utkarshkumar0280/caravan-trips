"""Every address comes from the environment (ADR-0009), so moving to the cloud
later is a configuration change, not a code change."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Read from MONGODB_URI and CARAVAN_DEMO_ENABLED, the same names the Java app used.
    mongodb_uri: str = "mongodb://localhost:27017/caravan?directConnection=true"
    caravan_demo_enabled: bool = True
