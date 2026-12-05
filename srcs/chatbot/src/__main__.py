from pydantic import BaseModel, TypeAdapter, ConfigDict
from llm_sdk import Small_LLM_Model
from typing import Literal
import json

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

class FunctionCallModel(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str
    name: str
    parameters: dict[str, float]

with open("./data/input/functions_definition.json") as f:
    definitions: list[DefintionModel] = TypeAdapter(list[DefintionModel]).validate_python(
        json.load(f)
    )

with open("./data/input/function_calling_tests.json") as f:
    prompts: list[PromptModel] = TypeAdapter(list[PromptModel]).validate_python(json.load(f))

main_prompt = f"""\
The following are functions definition available to answer the user request:
{'\n'.join(
    f'\t- {d.name} takes\
 ({', '.join(f'{k}: {v['type']}' for k, v in d.parameters.items())})\
 and returns {d.returns}'
    for d in definitions
)}

To answer the request follow the structure below:
{{
    "prompt": "prompt given by the user",
    "name": "function name found in functions defintion",
    "parameters": {{"the name of the parameter of the corresponding function": "value retrieved from the prompt"}} (there could be more than one parameter)
}}

Here's the user request:"""

model = Small_LLM_Model()


def forced(text: str) -> list[int]:
    return model.encode(text).tolist()[0]


functions_ids = [forced(d.name) for d in definitions]


def get_function_name(ctx: list[int]) -> list[int]:
    generated = []
    while True:
        n = len(generated)
        allowed = {c[n] for c in functions_ids if len(c) > n and c[:n] == generated}
        if not allowed:
            return generated
        elif len(allowed) == 1:
            generated.append(next(iter(allowed)))
        else:
            logits = model.get_logits_from_input_ids(ctx + generated)
            generated.append(max(allowed, key=logits.__getitem__))


digits_ids = [forced(d)[0] for d in "-.0123456789"]
COMMA: int = forced(",")[0]


def get_parameter(ctx: list[int]) -> list[int]:
    generated = []
    while True:
        logits = model.get_logits_from_input_ids(ctx + generated)
        best = max([*digits_ids, COMMA], key=logits.__getitem__)
        if best == COMMA:
            return generated
        generated.append(best)


results: list[FunctionCallModel] = []
for e in prompts:
    output = forced(f'{{\n\t"prompt": "{e.prompt}",\n\t"name": "')
    ctx = forced(f"{main_prompt} {e.prompt}")
    function_name_ids = get_function_name(ctx + output)
    output.extend(function_name_ids)
    function_name = model.decode(function_name_ids)
    function_params = next(
        (d.parameters for d in definitions if d.name == function_name), None
    )

    if function_params:
        params = list(function_params.keys())
        output.extend(forced(f'",\n\t"parameters": {{'))
        for p in params:
            output.extend(forced(f'"{p}": '))
            output.extend(forced(str(float(model.decode(get_parameter(ctx + output))))))
            if p != params[-1]:
                output.extend(forced(", "))
    output.extend(forced("}\n}"))
    results.append(json.loads(model.decode(output)))

with open("data/output/function_calls.json", "w") as out:
    json.dump(results, out, indent=2)
