from pydantic import BaseModel, TypeAdapter, ConfigDict
from llm_sdk import Small_LLM_Model
from typing import Literal
from math import isinf

AType = dict[Literal["type"], Literal["number", "string"]]


class DefintionModel(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str
    description: str
    parameters: dict[str, AType]
    returns: AType


class PromptModel(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str


with open("./data/input/functions_definition.json") as f:
    definitions = TypeAdapter(list[DefintionModel]).validate_json(f.read())

with open("./data/input/function_calling_tests.json") as f:
    prompts = TypeAdapter(list[PromptModel]).validate_json(f.read())

main_prompt = f"""\
functions definitons:
{'\n'.join(
    f'\t- {d.name} takes\
 ({', '.join(f'{k}: {v['type']}' for k, v in d.parameters.items())})\
 and returns {d.returns}'
    for d in definitions
)}
choose which function could solve the following request and retrieve the parameters from the request,\
your answer should be only: function_name(parameters_split_with_comma)\
"""

model = Small_LLM_Model()

encoded_funcs: list[list[int]] = [model.encode(d.name).tolist()[0] for d in definitions]
print(f"ENCODED_FUNCS = {encoded_funcs}")


def allowed_next(logits: list[float]) -> list[float]:
    return [v if v in s else float("-inf") for s in encoded_funcs for v in logits]


for e in prompts:
    output = {"prompt": e.prompt}
    ids = model.encode(f"{main_prompt} {e.prompt}").tolist()[0]

    function_ids: list[int] = []
    # for _ in range(20):
    logits = model.get_logits_from_input_ids(ids + function_ids)
    logits = allowed_next(logits)
    print(logits)
    print([v for v in logits if not isinf(v)])
    best = max(range(len(logits)), key=logits.__getitem__)
    print(f"BEST: {best}")
    function_ids.append(best)

    output["name"] = model.decode(function_ids)

    print(output)
    break
