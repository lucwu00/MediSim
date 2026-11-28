from functools import lru_cache

from openai import AsyncOpenAI

from . import config


@lru_cache
def client() -> AsyncOpenAI:
    return AsyncOpenAI(api_key=config.OPENAI_API_KEY, timeout=90, max_retries=1)


async def parse(model: str, system: str, user: str, schema, effort: str = "low"):
    """Structured output via the Responses API. Returns a Pydantic instance."""
    resp = await client().responses.parse(
        model=model,
        instructions=system,
        input=user,
        text_format=schema,
        reasoning={"effort": effort},
        store=False,
    )
    if resp.output_parsed is None:
        raise RuntimeError("Model returned no parseable output")
    return resp.output_parsed


async def text(model: str, system: str, user: str, effort: str = "low") -> str:
    resp = await client().responses.create(
        model=model, instructions=system, input=user, reasoning={"effort": effort}, store=False
    )
    return resp.output_text
