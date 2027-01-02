"""From the game root, run python tools/build_species_items.py CACHE after build_catalog.py."""
import argparse
import csv
import json
import re
from pathlib import Path

cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("cache", type=Path)
cli.add_argument("--catalog", type=Path, default=Path("catalog"))
cli.add_argument("--output", type=Path, help="Optionally stage outputs outside the catalogue")
args = cli.parse_args()
target = args.output or args.catalog
target.mkdir(parents=True, exist_ok=True)

def rows(name):
    with (args.cache / (name + ".csv")).open(encoding="utf-8-sig", newline="") as f:
        yield from csv.DictReader(f)

def read(name):
    return json.loads((args.catalog / (name + ".json")).read_text(encoding="utf8"))

def write(name, data):
    (target / (name + ".json")).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")

items, rules, encounters, sources = map(read, ("items", "evolutions", "encounters", "sources"))
dex = {p["id"]:p["identifier"] for p in rows("pokemon_species")}
species = {s:dict(dex=int(i), forms=[], incoming=[], outgoing=[], holders=[], users=[]) for i,s in dex.items()}
owner = {}
for p in rows("pokemon"):
    slug, form = dex[p["species_id"]], p["identifier"]
    assert form not in owner
    owner[form] = slug
    entry = species[slug]
    entry["forms"].append(form)
    if p["is_default"] == "1":
        assert "default" not in entry, slug
        entry["default"] = form
assert len(species) == len(dex) and all("default" in row for row in species.values())
groups = {g["id"]:g["identifier"] for g in rows("version_groups")}
generations = {g["identifier"]:int(g["generation_id"]) for g in rows("version_groups")}
versions = {v["identifier"]:groups[v["version_group_id"]] for v in rows("versions")}

for e in rules:
    assert e["group"] in generations
    species[e["from"]]["outgoing"].append(e["id"])
    species[e["to"]]["incoming"].append(e["id"])

# Showdown's itemUser entries sometimes identify cosmetic variants absent from
# pokemon.csv. Preserve these labels without claiming the default form uses them.
aliases = {"meowstic-f":"meowstic-female", "mimikyu-totem":"mimikyu-totem-disguised",
           "mimikyu-busted-totem":"mimikyu-totem-busted", "necrozma-dusk-mane":"necrozma-dusk",
           "necrozma-dawn-wings":"necrozma-dawn", "marowak-alola-totem":"marowak-totem"}
unresolved = []
def user(label):
    key = re.sub(r"\\u2019|[’']", "", label.lower()).replace(" ", "-")
    key = aliases.get(key, key)
    if key in species:
        return key, species[key]["default"]
    for f in (key, key+"-cap", key+"-mask"):
        if f in owner:
            return owner[f], f
    if key.startswith(("genesect-", "silvally-")):
        return key.split("-")[0], None
    return None, None

pairs = set()
for k, it in items.items():
    for i, h in enumerate(it["holders"]):
        form, version = h["species"], h["version"]
        assert version in versions and h["key"] == form+"@"+version and 0 <= h["percent"] <= 100
        species[owner[form]]["holders"].append([k, i])
        pairs.add(h["key"])
    for i, label in enumerate(it.get("showdown", {}).get("users", [])):
        slug, form = user(label)
        if slug:
            species[slug]["users"].append([k, i, form])
        else:
            unresolved.append([k, label])
assert set(encounters) <= pairs
assert sum(len(r["holders"]) for r in species.values()) == sources["holders"]
assert sum(len(r["incoming"]) for r in species.values()) == len(rules) == sources["evolutions"]
assert sum(len(r["outgoing"]) for r in species.values()) == len(rules)

# Retain upstream text and expose structured, generation-specific data. These
# are reference rules only. Never infer a gameplay implementation from prose.
for suffix, stat in zip(("weight","bracer","belt","lens","band","anklet"),
                        ("HP","Attack","Defense","Special Attack","Special Defense","Speed")):
    row = items["power-" + suffix]
    row.setdefault("sourceEffect", row["effect"])
    row["effect"] = f"Halves the holder’s Speed. Adds 8 {stat} EVs per eligible battle reward from Gen VII onward, or 4 in Gen IV–VI."
    row["training"] = dict(stat=stat, speedMultiplier=0.5, bonusByGeneration={"4":4,"7":8},
                           source="https://bulbapedia.bulbagarden.net/wiki/Power_item")
summary = dict(species=len(species), forms=len(owner), versions=len(versions), rules=len(rules),
               speciesWithHolders=sum(bool(r["holders"]) for r in species.values()),
               holders=sources["holders"], pairs=len(pairs), withAreas=len(encounters),
               linkedUsers=sum(len(r["users"]) for r in species.values()), unmatchedUsers=unresolved)
write("items", items)
write("species-items", dict(summary=summary, versions=versions, generations=generations, species=species))
print(summary)
