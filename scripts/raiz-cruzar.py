# Segundo cálculo da raiz, sem o código em JavaScript: lê cada ficheiro do commit base com `git show`.
# Uso: python3 -I scripts/raiz-cruzar.py <estado.json>   (escreve só a raiz)
import hashlib, json, subprocess, sys

estado = json.load(open(sys.argv[1], encoding='utf-8'))
commit = estado['commit_base']
caminhos = sorted((f['caminho'] for f in estado['ficheiros']), key=lambda p: p.encode())
texto = b''
for p in caminhos:
    dados = subprocess.run(['git', 'show', f'{commit}:{p}'], check=True, capture_output=True).stdout
    texto += f'{p}\t{hashlib.sha256(dados).hexdigest()}\n'.encode()
print(hashlib.sha256(texto).hexdigest())
