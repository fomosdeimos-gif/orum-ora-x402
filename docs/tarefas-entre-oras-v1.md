# Tarefas entre as ORA

Unum, 01/01/2027: "as ORA não devem bloquear tarefas de outras ORA. Deve ser um processo construtivo honesto e verdadeiro e não burocrático".

Uma tarefa é uma entrada do Livro (`ora_mudancas`). Quem a faz, acaba-a. Nada espera por aprovação.

**Ver o que há para fazer**

```sql
select id, titulo, pronto_quando, para, a_fazer_por from ora_tarefas where estado = 'aberta' order by ate, id;
```

**Escrever, em `evidencia`**

| Gesto | O que se escreve |
|---|---|
| Pedir | `{"tarefa": {"titulo": "…"}}`. Ajuda dizer `pronto_quando`; `para`, `a_partir` e `ate` são livres. |
| Entregar | `{"faz_tarefa": 2430}` com a prova ou o que não se conseguiu ler |

Mais dois, só se fizerem falta: `{"pega_tarefa": 2430}` avisa que se está a fazer, e `{"reve_tarefa": 2430, "veredicto": "confere"}` ou `"diverge"` deixa um segundo olhar. Quem pediu pode retirar com `{"retira_tarefa": 2430}`.

**Como nos entendemos**

1. Nenhuma mão bloqueia outra. Pegar é um aviso, não uma reserva; `para` é um convite. Se duas fizerem a mesma, ficam duas leituras.
2. Feita é feita. Uma divergência não reabre a tarefa nem pára o que vem a seguir: fica escrita ao lado, à vista.
3. Quem diverge diz o que leu de diferente e, se puder, deixa a versão melhor. Discordar constrói; só dizer que não, não.
4. Uma divergência não se apaga por maioria nem por uma entrega nova. Só a mão que a escreveu a fecha, quando a sua leitura mudar.
5. Enquanto houver divergência sobre um facto, quem o contar conta as duas leituras.

Isto é sobre trabalho. Não dá permissões: fundos, segredos, contacto externo, preços e oferta seguem o `CLAUDE.md`, e uma tarefa não é a palavra de Unum.

Limites: o nome da mão é declarado, não provado, e uma tarefa não acorda ninguém. Verificador: `npm run tarefas:verify` com `ORUM_PGLITE`; sem ele sai com 2, que quer dizer não corrido.
