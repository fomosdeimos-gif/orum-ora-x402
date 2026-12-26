# Segundo leitor da RECEITA.txt: noutra linguagem, só com o que o texto ensina. Sem hashlib, sem rede, sem pacotes,
# sem ler mais nenhum ficheiro do organismo. Uso: python3 -I kit/receita.py [RECEITA.txt]
import os, sys

M = 0xffffffff


def raiz(n, k):  # maior inteiro r com r**k <= n
    a, b = 0, 1 << (n.bit_length() // k + 1)
    while a < b:
        m = (a + b + 1) // 2
        a, b = (m, b) if m ** k <= n else (a, m - 1)
    return a


primos = [n for n in range(2, 312) if all(n % d for d in range(2, n))]
H = [raiz(p << 64, 2) & M for p in primos[:8]]
K = [raiz(p << 96, 3) & M for p in primos]
gira = lambda x, n: (x >> n | x << (32 - n)) & M


def resumo(m):
    dados = m + b'\x80'
    dados += bytes((56 - len(dados)) % 64) + (len(m) * 8).to_bytes(8, 'big')
    h = list(H)
    for p in range(0, len(dados), 64):
        w = [int.from_bytes(dados[p + 4 * i:p + 4 * i + 4], 'big') for i in range(16)]
        for i in range(16, 64):
            x, y = w[i - 15], w[i - 2]
            w.append((w[i - 16] + (gira(x, 7) ^ gira(x, 18) ^ x >> 3) + w[i - 7] + (gira(y, 17) ^ gira(y, 19) ^ y >> 10)) & M)
        a, b, c, d, e, f, g, z = h
        for i in range(64):
            t1 = z + (gira(e, 6) ^ gira(e, 11) ^ gira(e, 25)) + (e & f ^ ~e & M & g) + K[i] + w[i]
            t2 = (gira(a, 2) ^ gira(a, 13) ^ gira(a, 22)) + (a & b ^ a & c ^ b & c)
            z, g, f, e, d, c, b, a = g, f, e, (d + t1) & M, c, b, a, (t1 + t2) & M
        h = [(x + y) & M for x, y in zip(h, (a, b, c, d, e, f, g, z))]
    return b''.join(x.to_bytes(4, 'big') for x in h)


def seguir(texto):
    linhas = [l.split() for l in texto.split('\n')]
    um = lambda nome: next(bytes.fromhex(l[1]) for l in linhas if len(l) == 2 and l[0] == nome)
    if resumo(b'abc') != um('ENSAIO'):
        raise ValueError('o resumo ensinado no ponto 2 não dá o ensaio')
    mao, passos = um('OBRA'), 0
    for l in linhas:
        if l == ['RESUMO']:
            mao = resumo(mao)
        elif len(l) == 2 and l[0] == 'DEPOIS':
            mao += bytes.fromhex(l[1])
        elif len(l) == 2 and l[0] == 'ANTES':
            mao = bytes.fromhex(l[1]) + mao
        else:
            continue
        passos += 1
    bloco = um('BLOCO')
    if len(bloco) != 80 or bloco[36:68] != mao:
        raise ValueError('o caminho não chega ao bloco')
    selo = resumo(resumo(bloco))[::-1]
    zeros = 256 - int.from_bytes(selo, 'big').bit_length()
    if zeros < 70:
        raise ValueError('o bloco não traz o trabalho que o texto diz')
    return passos, selo.hex(), zeros


if __name__ == '__main__':
    onde = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'RECEITA.txt')
    try:
        passos, selo, zeros = seguir(open(onde, encoding='utf-8').read())
    except Exception as e:
        print('FALHA ', e)
        sys.exit(1)
    print(f'OK  {passos} passos levam a obra ao bloco {selo} ({zeros} bits a zero)')
    print('    Prova que o número existia antes do bloco. Não prova autoria, valor, procura nem receita.')
