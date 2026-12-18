"""Portão de estudo: não modela roupa sem o estudo de padrões registrado.

Uso: python3 -I scripts/roupa-gate.py direcao/padroes-roupao.md
Sai com código 1 se o arquivo não existir, se faltar uma seção obrigatória
ou se ainda houver TODO. Os scripts de roupa chamam este portão antes do Blender.
"""
import os
import sys

SECOES = [
    '## Normas consultadas',
    '## Medidas do corpo',
    '## Folga',
    '## Referências abertas e licença',
    '## Decisão',
]

caminho = sys.argv[1] if len(sys.argv) > 1 else 'direcao/padroes-roupao.md'
if not os.path.isfile(caminho):
    print(f'BLOQUEADO: falta {caminho}. Faça o estudo de padrões antes de modelar.')
    sys.exit(1)
texto = open(caminho, encoding='utf-8').read()
faltando = [s for s in SECOES if s not in texto]
if faltando:
    print('BLOQUEADO: seções faltando:', faltando)
    sys.exit(1)
if 'TODO' in texto:
    print('BLOQUEADO: ainda há TODO no estudo de padrões.')
    sys.exit(1)
print('OK: estudo de padrões registrado.')
