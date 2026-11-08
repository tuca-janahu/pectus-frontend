"""Atualiza as malhas simplificadas do IBGE usadas pelo dashboard.

Execute manualmente: python scripts/download-dashboard-maps.py
As malhas são servidas pelo frontend; o dashboard não consulta o IBGE em tempo real.
"""

import gzip
import json
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.request import urlopen


ESTADOS = (11, 12, 13, 14, 15, 16, 17, 21, 22, 23, 24, 25, 26, 27, 28, 29,
           31, 32, 33, 35, 41, 42, 43, 50, 51, 52, 53)
DESTINO = Path(__file__).resolve().parents[1] / "public" / "maps"
BASE = "https://servicodados.ibge.gov.br/api/v3/malhas"


def baixar(codigo: int | None) -> tuple[str, int, int]:
    if codigo is None:
        nome = "br-ufs.json"
        url = f"{BASE}/paises/BR?formato=application/json&intrarregiao=UF&qualidade=minima"
        esperado = 27
        tamanho_codigo = 2
    else:
        nome = f"uf-{codigo}-municipios.json"
        url = f"{BASE}/estados/{codigo}?formato=application/json&intrarregiao=municipio&qualidade=minima"
        esperado = 1
        tamanho_codigo = 7

    bruto = urlopen(url, timeout=60).read()
    dados = json.loads(gzip.decompress(bruto) if bruto[:2] == bytes((31, 139)) else bruto)
    if dados.get("type") != "Topology" or len(dados.get("objects", {})) != 1:
        raise ValueError(f"Malha inválida: {nome}")
    geometrias = next(iter(dados["objects"].values()))["geometries"]
    codigos = [str(geometria["properties"]["codarea"]) for geometria in geometrias]
    if len(codigos) < esperado or len(set(codigos)) != len(codigos):
        raise ValueError(f"Quantidade ou códigos duplicados: {nome}")
    if any(len(valor) != tamanho_codigo for valor in codigos):
        raise ValueError(f"Formato de código inesperado: {nome}")
    if codigo is None and set(map(int, codigos)) != set(ESTADOS):
        raise ValueError("Os códigos das UFs não correspondem ao cadastro do PECTUS")
    if codigo is not None and any(not valor.startswith(str(codigo)) for valor in codigos):
        raise ValueError(f"Município fora da UF {codigo}")
    if codigo == 15 and not {1501402, 1500800, 1504422, 1501501, 1506351, 1506500, 1502400, 1501303}.issubset(set(map(int, codigos))):
        raise ValueError("Municípios da Região Metropolitana de Belém ausentes")
    if codigo == 53 and 5300108 not in set(map(int, codigos)):
        raise ValueError("Brasília ausente da malha do Distrito Federal")

    destino = DESTINO / nome
    destino.write_text(json.dumps(dados, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    return nome, len(geometrias), destino.stat().st_size


def main() -> None:
    DESTINO.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as pool:
        tarefas = {pool.submit(baixar, codigo): codigo for codigo in (None, *ESTADOS)}
        for tarefa in as_completed(tarefas):
            nome, quantidade, bytes_arquivo = tarefa.result()
            print(f"{nome}: {quantidade} regiões, {bytes_arquivo} bytes")


if __name__ == "__main__":
    main()
