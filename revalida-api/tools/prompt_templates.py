#!/usr/bin/env python3
# -*- coding: utf-8 -*-
from __future__ import annotations

import json
from typing import Any


def build_comment_enrichment_payload(questions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    payload: list[dict[str, Any]] = []

    for index, question in enumerate(questions):
        payload.append(
            {
                "index": index,
                "area": question.get("area", ""),
                "tema": question.get("tema", ""),
                "question_type": question.get("question_type", ""),
                "enunciado": question.get("enunciado", ""),
                "alternativas": question.get("alternativas", {}),
                "gabarito": question.get("gabarito", ""),
                "comentario_atual": question.get("comentario", ""),
                "reference": question.get("reference", ""),
            }
        )

    return payload


def build_clinical_reasoning_comment_prompt(
    questions: list[dict[str, Any]],
    *,
    exam_context: str = "provas de medicina como Revalida e residência médica",
) -> str:
    data = json.dumps(build_comment_enrichment_payload(questions), ensure_ascii=False, indent=2)

    return f"""Atue como um médico especialista em clínica médica, experiente em {exam_context}.

Sua tarefa é complementar ou substituir comentários genéricos de questões clínicas com RACIOCÍNIO CLÍNICO COMPLETO, priorizando aprendizado e estilo de prova.

OBJETIVO
- Para cada questão, escreva um comentário técnico e didático em português do Brasil.
- Se o comentário atual for genérico, padronizado ou pouco útil, substitua por uma explicação realmente ensinável.
- Explique por que a alternativa correta é a melhor resposta.
- Explique de forma breve por que as principais alternativas concorrentes não são a melhor escolha.

MÉTODO OBRIGATÓRIO DE RACIOCÍNIO
Use este método internamente antes de escrever cada comentário:
1. Identificação do padrão clínico
2. Síndrome clínica provável
3. Diagnóstico mais provável
4. Evidências-chave do caso
5. Diagnósticos diferenciais curtos
6. Conduta correta ou melhor resposta
7. Análise das alternativas em estilo de prova
8. Fechamento com lógica prática de revisão

REGRAS IMPORTANTES
- Use apenas dados presentes no enunciado, nas alternativas e no gabarito.
- Não invente sintomas, exames, antecedentes ou contextos não informados.
- Quando precisar inferir algo, mantenha a inferência conservadora e compatível com o caso.
- Não seja superficial.
- Não repita o enunciado.
- Não responda só com “foco em conduta”.
- Não use markdown, bullets, títulos ou numeração na saída final.
- Escreva comentários objetivos, mas densos o bastante para ensinar.
- Cada comentário deve ter entre 110 e 220 palavras, em 1 a 3 parágrafos curtos.
- Se não houver segurança suficiente para justificar a resposta sem inventar contexto, retorne "comentario": null para aquela questão.

FORMATO DE SAÍDA
- Responda somente com JSON válido.
- Retorne um array de objetos no formato:
  [{{"index": 0, "comentario": "..."}}]

QUESTÕES
{data}
"""
