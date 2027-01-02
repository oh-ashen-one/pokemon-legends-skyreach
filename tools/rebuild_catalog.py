"""Regenerate offline data from a dedicated cache. Run from the repository root."""
import subprocess
import sys
from pathlib import Path

cache = Path(sys.argv[1]).resolve()
for tool, args in [
    ('build_catalog', [cache]),
    ('build_national', [cache]),
    ('build_dex_moves', [cache, 'catalog/dex-moves.json']),
    ('build_move_reference', [cache/'moves.ts', 'catalog/moves.json']),
    ('build_species_items', [cache]),
]:
    subprocess.run([sys.executable, f'tools/{tool}.py', *args], check=True)
