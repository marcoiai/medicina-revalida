<?php

namespace App\Console\Commands;

use App\Models\Question;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;
use Throwable;

class RevalidaGenerateCommand extends Command
{
    protected $signature = 'revalida:generate
        {--amount= : Quantidade total de questões a planejar}
        {--area=all : Área específica (clinica, go, pediatria, cirurgia, preventiva) ou all}
        {--batch-size= : Quantidade por lote de prompt}
        {--output-dir=storage/imports/generated : Diretório base para runs}
        {--run-id= : Identificador manual do run}
        {--seed= : Seed numérica para distribuição determinística}
        {--ai-provider= : Provedor de IA para geração automática (openai ou gemini)}
        {--reference-examples= : Quantidade máxima de referências internas por lote}
        {--with-ai : Executa o gerador de IA após criar os prompts}';

    protected $description = 'Planeja e cria lotes de geração de questões estilo Revalida 1ª fase';

    public function handle(): int
    {
        $config = config('revalida_generation');
        $aiEnabled = (bool) config('features.ai_enabled', true);
        if (!is_array($config) || !isset($config['areas'], $config['style_mix'], $config['style_angles'], $config['difficulty_mix'])) {
            $this->error('Configuração revalida_generation inválida ou ausente.');
            return self::FAILURE;
        }

        $amount = max(1, (int) ($this->option('amount') ?: ($config['default_amount'] ?? 200)));
        $batchSize = max(1, (int) ($this->option('batch-size') ?: ($config['default_batch_size'] ?? 25)));
        $seed = $this->resolveSeed();
        $areaFilter = (string) ($this->option('area') ?? 'all');
        $aiProvider = $this->resolveAiProvider();
        if ($aiProvider === false) {
            return self::FAILURE;
        }

        $referenceExamplesPerBatch = max(
            0,
            (int) ($this->option('reference-examples') ?: ($config['reference_examples_per_batch'] ?? 4))
        );
        $selectedAreas = $this->resolveAreaKeys($areaFilter, (array) $config['areas']);

        if ($selectedAreas === []) {
            $this->error("Área inválida: {$areaFilter}");
            return self::FAILURE;
        }

        $runId = $this->resolveRunId();
        $runDir = $this->prepareRunDirectory((string) $this->option('output-dir'), $runId);
        $promptsDir = $runDir . DIRECTORY_SEPARATOR . 'prompts';

        if (!is_dir($promptsDir) && !mkdir($promptsDir, 0777, true) && !is_dir($promptsDir)) {
            $this->error("Não foi possível criar o diretório de prompts: {$promptsDir}");
            return self::FAILURE;
        }

        $referenceBank = $this->loadReferenceBank($selectedAreas, $config);
        $distribution = $this->buildAreaDistribution($amount, $selectedAreas, (array) $config['areas']);
        $plan = $this->buildPlan(
            runId: $runId,
            seed: $seed,
            amount: $amount,
            batchSize: $batchSize,
            distribution: $distribution,
            config: $config,
            referenceBank: $referenceBank,
            referenceExamplesPerBatch: $referenceExamplesPerBatch,
        );

        foreach ($plan['batches'] as &$batch) {
            $promptPath = $promptsDir . DIRECTORY_SEPARATOR . $batch['file_name'];
            file_put_contents($promptPath, $this->buildPrompt($batch, $config));
            $batch['prompt_path'] = $this->toRelativeBasePath($promptPath);
        }
        unset($batch);

        $planPath = $runDir . DIRECTORY_SEPARATOR . 'generation_plan.json';
        file_put_contents(
            $planPath,
            json_encode($plan, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
        );

        $this->info("Run criado: {$runId}");
        $this->line('Plano: ' . $this->toRelativeBasePath($planPath));
        $this->line('Prompts: ' . $this->toRelativeBasePath($promptsDir));
        $this->line('Distribuição:');
        foreach ($distribution as $areaKey => $count) {
            $label = (string) $config['areas'][$areaKey]['label'];
            $this->line("- {$label}: {$count}");

            $referenceCount = count($referenceBank[$areaKey] ?? []);
            if ($referenceCount > 0) {
                $this->line("  Referências internas carregadas: {$referenceCount}");
            } else {
                $this->line('  Referências internas carregadas: 0 (IA vai operar sem grounding local direto)');
            }
        }

        $withAi = (bool) $this->option('with-ai');
        if ($withAi && !$aiEnabled) {
            $this->warn('AI_ENABLED=false no .env. Vou gerar apenas o plano e os prompts, sem chamar a IA.');
            $withAi = false;
        }

        if ($withAi) {
            $generatedPath = $runDir . DIRECTORY_SEPARATOR . 'questions.generated.json';
            $rejectedPath = $runDir . DIRECTORY_SEPARATOR . 'questions.rejected.json';

            $result = $this->runAiGeneration(
                $promptsDir,
                $generatedPath,
                $rejectedPath,
                $aiProvider === '' ? null : $aiProvider,
            );
            if ($result !== self::SUCCESS) {
                return $result;
            }

            $this->line('Saída gerada: ' . $this->toRelativeBasePath($generatedPath));
            $this->line('Rejeitados: ' . $this->toRelativeBasePath($rejectedPath));
            $this->line("Próximo passo: php artisan revalida:review --run={$runId}");
            return self::SUCCESS;
        }

        $this->line("Próximo passo: php artisan revalida:review --run={$runId}");
        if ($aiEnabled) {
            $providerLiteral = $aiProvider !== '' ? " --ai-provider={$aiProvider}" : '';
            $this->line("Se quiser gerar via IA no mesmo fluxo: php artisan revalida:generate --run-id={$runId} --amount={$amount} --area={$areaFilter} --batch-size={$batchSize}{$providerLiteral} --with-ai");
        } else {
            $this->line('IA globalmente desligada via AI_ENABLED=false no .env.');
        }

        return self::SUCCESS;
    }

    /**
     * @param array<string, array<string, mixed>> $areas
     * @return string[]
     */
    private function resolveAreaKeys(string $areaFilter, array $areas): array
    {
        $normalized = $this->normalizeText($areaFilter);
        if ($normalized === '' || $normalized === 'all') {
            return array_keys($areas);
        }

        foreach ($areas as $key => $area) {
            $aliases = array_map([$this, 'normalizeText'], $area['aliases'] ?? []);
            $aliases[] = $this->normalizeText((string) $key);
            $aliases[] = $this->normalizeText((string) ($area['label'] ?? ''));
            $aliases = array_values(array_filter(array_unique($aliases)));

            if (in_array($normalized, $aliases, true)) {
                return [$key];
            }
        }

        return [];
    }

    private function resolveSeed(): int
    {
        $seedOption = $this->option('seed');
        if ($seedOption !== null && $seedOption !== '') {
            return (int) $seedOption;
        }

        return random_int(10_000, 999_999);
    }

    private function resolveRunId(): string
    {
        $runId = trim((string) ($this->option('run-id') ?? ''));
        if ($runId !== '') {
            return Str::slug($runId, '_');
        }

        return 'run_' . now()->format('Ymd_His');
    }

    private function prepareRunDirectory(string $baseDir, string $runId): string
    {
        $root = base_path(trim($baseDir, '/'));
        if (!is_dir($root)) {
            mkdir($root, 0777, true);
        }

        $runDir = $root . DIRECTORY_SEPARATOR . $runId;
        if (!is_dir($runDir)) {
            mkdir($runDir, 0777, true);
        }

        return $runDir;
    }

    /**
     * @param string[] $selectedAreas
     * @param array<string, array<string, mixed>> $areas
     * @return array<string, int>
     */
    private function buildAreaDistribution(int $amount, array $selectedAreas, array $areas): array
    {
        if (count($selectedAreas) === 1) {
            return [$selectedAreas[0] => $amount];
        }

        $weights = [];
        foreach ($selectedAreas as $key) {
            $weights[$key] = (float) ($areas[$key]['weight'] ?? 0);
        }

        $totalWeight = array_sum($weights);
        if ($totalWeight <= 0) {
            $equal = intdiv($amount, count($selectedAreas));
            $distribution = array_fill_keys($selectedAreas, $equal);
            $remainder = $amount - array_sum($distribution);
            for ($i = 0; $i < $remainder; $i++) {
                $distribution[$selectedAreas[$i]]++;
            }

            return $distribution;
        }

        $base = [];
        $remainders = [];
        $allocated = 0;
        foreach ($weights as $key => $weight) {
            $exact = $amount * ($weight / $totalWeight);
            $base[$key] = (int) floor($exact);
            $remainders[$key] = $exact - $base[$key];
            $allocated += $base[$key];
        }

        $remaining = $amount - $allocated;
        arsort($remainders);
        foreach (array_keys($remainders) as $key) {
            if ($remaining <= 0) {
                break;
            }
            $base[$key]++;
            $remaining--;
        }

        return $base;
    }

    /**
     * @param array<string, int> $distribution
     * @param array<string, mixed> $config
     * @param array<string, array<int, array<string, mixed>>> $referenceBank
     * @return array<string, mixed>
     */
    private function buildPlan(
        string $runId,
        int $seed,
        int $amount,
        int $batchSize,
        array $distribution,
        array $config,
        array $referenceBank,
        int $referenceExamplesPerBatch,
    ): array {
        $batches = [];
        $batchCursor = 1;

        foreach ($distribution as $areaKey => $count) {
            $areaConfig = $config['areas'][$areaKey];
            $areaReferences = $referenceBank[$areaKey] ?? [];
            $topics = $this->seededShuffle((array) $areaConfig['topics'], "{$seed}|{$areaKey}|topics");
            $styles = $this->buildStyleSequence($count, (array) $config['style_mix'], "{$seed}|{$areaKey}|styles");
            $difficulties = $this->buildDifficultySequence($count, (array) $config['difficulty_mix'], "{$seed}|{$areaKey}|difficulties");

            $questions = [];
            for ($index = 0; $index < $count; $index++) {
                $style = $styles[$index];
                $angles = (array) ($config['style_angles'][$style] ?? []);
                $angle = $angles[$index % max(1, count($angles))] ?? 'conduta baseada no SUS';
                $topic = $topics[$index % max(1, count($topics))] ?? 'Tema geral do Revalida';
                $difficulty = $difficulties[$index] ?? 'Média';
                $coverage = $this->analyzeTopicCoverage($topic, $areaReferences);

                $questions[] = [
                    'slot' => $index + 1,
                    'tema_base' => $topic,
                    'estilo' => $style,
                    'angulo' => $angle,
                    'dificuldade_alvo' => $difficulty,
                    'cobertura_banco' => $coverage['status'],
                    'observacao_banco' => $coverage['note'],
                    'referencias_banco' => $coverage['examples'],
                ];
            }

            foreach (array_chunk($questions, $batchSize) as $chunkIndex => $chunk) {
                $batchId = sprintf('batch_%03d', $batchCursor);
                $batches[] = [
                    'batch_id' => $batchId,
                    'file_name' => "{$batchId}_{$areaKey}.prompt.txt",
                    'run_id' => $runId,
                    'area_key' => $areaKey,
                    'area_label' => (string) $areaConfig['label'],
                    'question_target' => count($chunk),
                    'style_distribution' => $this->countStyles($chunk),
                    'difficulty_distribution' => $this->countDifficulties($chunk),
                    'coverage_summary' => $this->summarizeCoverage($chunk),
                    'reference_examples' => $this->collectBatchReferenceExamples($chunk, $referenceExamplesPerBatch),
                    'bank_reference_pool_size' => count($areaReferences),
                    'topics' => $chunk,
                    'reference' => "revalida_seed_bank | {$runId} | {$batchId}",
                    'tags' => ['revalida', 'primeira_fase', $areaKey, $batchId],
                    'chunk_index' => $chunkIndex + 1,
                ];
                $batchCursor++;
            }
        }

        return [
            'run_id' => $runId,
            'created_at' => now()->toIso8601String(),
            'seed' => $seed,
            'amount' => $amount,
            'batch_size' => $batchSize,
            'exam' => (string) ($config['exam'] ?? 'Revalida'),
            'phase' => (string) ($config['phase'] ?? 'first'),
            'distribution' => $distribution,
            'reference_examples_per_batch' => $referenceExamplesPerBatch,
            'reference_pool_by_area' => array_map(static fn (array $items): int => count($items), $referenceBank),
            'batches' => $batches,
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $chunk
     * @return array<string, int>
     */
    private function countStyles(array $chunk): array
    {
        $counts = [];
        foreach ($chunk as $item) {
            $style = (string) ($item['estilo'] ?? 'desconhecido');
            $counts[$style] = ($counts[$style] ?? 0) + 1;
        }

        return $counts;
    }

    /**
     * @param array<int, array<string, mixed>> $chunk
     * @return array<string, int>
     */
    private function countDifficulties(array $chunk): array
    {
        $counts = [];
        foreach ($chunk as $item) {
            $difficulty = (string) ($item['dificuldade_alvo'] ?? 'Média');
            $counts[$difficulty] = ($counts[$difficulty] ?? 0) + 1;
        }

        return $counts;
    }

    /**
     * @param array<int, string> $items
     * @return array<int, string>
     */
    private function seededShuffle(array $items, string $seedKey): array
    {
        return Collection::make($items)
            ->map(fn (string $item, int $index): array => [
                'value' => $item,
                'sort' => sprintf('%u', crc32($seedKey . '|' . $index . '|' . $item)),
            ])
            ->sortBy('sort')
            ->pluck('value')
            ->values()
            ->all();
    }

    /**
     * @param array<string, int> $mix
     * @return array<int, string>
     */
    private function buildStyleSequence(int $count, array $mix, string $seedKey): array
    {
        $totalWeight = max(1, array_sum($mix));
        $base = [];
        $remainders = [];
        $allocated = 0;

        foreach ($mix as $style => $weight) {
            $exact = $count * ($weight / $totalWeight);
            $base[$style] = (int) floor($exact);
            $remainders[$style] = $exact - $base[$style];
            $allocated += $base[$style];
        }

        $remaining = $count - $allocated;
        arsort($remainders);
        foreach (array_keys($remainders) as $style) {
            if ($remaining <= 0) {
                break;
            }
            $base[$style]++;
            $remaining--;
        }

        $sequence = [];
        foreach ($base as $style => $styleCount) {
            for ($i = 0; $i < $styleCount; $i++) {
                $sequence[] = $style;
            }
        }

        return $this->seededShuffle($sequence, $seedKey);
    }

    /**
     * @param array<string, int> $mix
     * @return array<int, string>
     */
    private function buildDifficultySequence(int $count, array $mix, string $seedKey): array
    {
        return $this->buildStyleSequence($count, $mix, $seedKey);
    }

    /**
     * @param array<string, mixed> $batch
     * @param array<string, mixed> $config
     */
    private function buildPrompt(array $batch, array $config): string
    {
        $topicLines = [];
        foreach ($batch['topics'] as $item) {
            $topicLines[] = sprintf(
                '- Tema base: %s | Estilo: %s | Ângulo: %s | Dificuldade alvo: %s | Cobertura do banco: %s',
                $item['tema_base'],
                $item['estilo'],
                $item['angulo'],
                $item['dificuldade_alvo'] ?? 'Média',
                $this->coverageStatusLabel((string) ($item['cobertura_banco'] ?? 'sem_cobertura'))
            );
        }

        $styleLines = [];
        foreach ($batch['style_distribution'] as $style => $count) {
            $styleLines[] = "- {$style}: {$count}";
        }

        $difficultyLines = [];
        foreach ($batch['difficulty_distribution'] as $difficulty => $count) {
            $difficultyLines[] = "- {$difficulty}: {$count}";
        }

        $coverageSummary = (array) ($batch['coverage_summary'] ?? []);
        $coverageLines = [
            '- Boa cobertura no banco: ' . (int) ($coverageSummary['boa'] ?? 0),
            '- Cobertura leve no banco: ' . (int) ($coverageSummary['leve'] ?? 0),
            '- Sem cobertura direta no banco: ' . (int) ($coverageSummary['sem_cobertura'] ?? 0),
        ];

        $referenceLines = [];
        foreach ((array) ($batch['reference_examples'] ?? []) as $index => $example) {
            $referenceLines[] = sprintf(
                '- Exemplo %d | Tema: %s | Área: %s | Fonte: %s | Origem: %s | Resumo: %s',
                $index + 1,
                $example['tema'] ?? 'Tema não informado',
                $example['area'] ?? 'Área não informada',
                $example['fonte'] ?? 'Banco interno Revalida',
                $example['origin'] ?? 'desconhecida',
                $example['enunciado_resumo'] ?? 'Sem resumo disponível'
            );
        }

        if ($referenceLines === []) {
            $referenceLines[] = '- Nenhuma referência interna foi carregada para este lote; complete as lacunas com IA, mas mantenha linguagem de prova oficial e segurança técnica.';
        }

        $tagsLiteral = json_encode($batch['tags'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $reference = (string) $batch['reference'];
        $areaLabel = (string) $batch['area_label'];
        $origin = (string) ($config['origin'] ?? 'ai_seeded');
        $status = (string) ($config['status'] ?? 'draft');
        $questionTarget = (int) $batch['question_target'];

        return <<<PROMPT
Você é um elaborador técnico de questões médicas estilo Revalida INEP.
Gere EXATAMENTE {$questionTarget} questões inéditas da 1ª fase do Revalida.

Parâmetros obrigatórios do lote:
- Área principal: {$areaLabel}
- Fase: 1ª fase
- Mistura desejada do lote:
{$this->indentLines($styleLines)}
- Mistura de dificuldade desejada:
{$this->indentLines($difficultyLines)}
- Cobertura do banco interno neste lote:
{$this->indentLines($coverageLines)}
- Priorize linguagem de prova oficial, contexto SUS e raciocínio clínico defensável.
- Use 5 alternativas completas (A, B, C, D, E).
- Deve haver apenas 1 alternativa correta.
- A maioria das questões deve ser Média ou Difícil. Questões fáceis devem ser minoria clara.
- Distratores devem ser plausíveis e competir com a correta na primeira leitura, mas apenas 1 resposta pode permanecer defensável após análise técnica.
- Use informação-pivô no enunciado para discriminar a melhor resposta.
- Não transforme dificuldade em obscuridade, pegadinha semântica ou ambiguidade real.
- Não crie "alternativas irmãs": duas opções do mesmo tronco diagnóstico ou da mesma base de conduta, separadas apenas por nuance escondida.
- Se a pergunta for de diagnóstico, as alternativas devem competir em diagnóstico e não repetir a mesma doença-base com roupas diferentes.
- Se a pergunta for de conduta, as alternativas devem competir em conduta e não repetir o mesmo diagnóstico-base de forma disfarçada.
- Só use alternativas da mesma família quando o enunciado trouxer um discriminador explícito, central e suficiente para sustentar uma única resposta.
- Evite repetição literal entre enunciados e entre alternativas.
- Não gere habilidades clínicas/estação prática.
- Use o banco interno abaixo apenas para calibrar linguagem, profundidade, nível de detalhe e padrões de prova.
- NÃO copie enunciados, alternativas, comentários, sequências de dados clínicos nem o mesmo núcleo decisório dos exemplos.
- Quando um tema estiver com "Sem cobertura direta", use IA para preencher essa lacuna com questão nova, tecnicamente segura e sem inventar controvérsias.
- Quando houver "Boa cobertura", varie o caso, o discriminador central e o eixo decisório para não duplicar o banco.

Referências internas do banco para grounding:
{$this->indentLines($referenceLines)}

Sementes temáticas para cobrir no lote:
{$this->indentLines($topicLines)}

Regras de formato:
- Retorne APENAS JSON válido.
- O array deve começar com [ e terminar com ].
- Cada questão deve seguir exatamente este formato:

[
  {
    "area": "{$areaLabel}",
    "tema": "...",
    "dificuldade": "Fácil | Média | Difícil",
    "enunciado": "...",
    "alternativas": {
      "A": "...",
      "B": "...",
      "C": "...",
      "D": "...",
      "E": "..."
    },
    "gabarito": "A",
    "comentario": "Explique por que a correta está correta e por que as demais não são a melhor resposta.",
    "origin": "{$origin}",
    "status": "{$status}",
    "reference": "{$reference}",
    "tags": {$tagsLiteral}
  }
]

PROMPT;
    }

    /**
     * @param array<int, string> $lines
     */
    private function indentLines(array $lines): string
    {
        return implode("\n", array_map(static fn (string $line): string => $line, $lines));
    }

    private function runAiGeneration(
        string $promptsDir,
        string $generatedPath,
        string $rejectedPath,
        ?string $aiProvider = null,
    ): int {
        $command = [
            is_file(base_path('.venv/bin/python3')) ? base_path('.venv/bin/python3') : 'python3',
            base_path('tools/auto_generate_questions.py'),
            '--input-dir',
            $promptsDir,
            '--output-file',
            $generatedPath,
            '--rejected-file',
            $rejectedPath,
            '--exam',
            'revalida',
            '--phase',
            'first',
        ];

        $environment = $_ENV;
        if ($aiProvider !== null && $aiProvider !== '') {
            $environment['QUESTION_AI_PROVIDER'] = $aiProvider;
        }

        $process = new Process($command, base_path(), $environment);
        $process->setTimeout(null);
        $process->run(function (string $type, string $buffer): void {
            $this->output->write($buffer);
        });

        if (!$process->isSuccessful()) {
            $this->error('Falha na geração automática via IA.');
            return self::FAILURE;
        }

        return self::SUCCESS;
    }

    private function resolveAiProvider(): string|false
    {
        $provider = strtolower(trim((string) ($this->option('ai-provider') ?? '')));
        if ($provider === '') {
            return '';
        }

        if (!in_array($provider, ['openai', 'gemini'], true)) {
            $this->error('Provedor de IA inválido. Use openai ou gemini.');
            return false;
        }

        return $provider;
    }

    /**
     * @param string[] $selectedAreas
     * @param array<string, mixed> $config
     * @return array<string, array<int, array<string, mixed>>>
     */
    private function loadReferenceBank(array $selectedAreas, array $config): array
    {
        $limit = max(0, (int) ($config['reference_candidates_per_area'] ?? 36));
        $bank = [];

        foreach ($selectedAreas as $areaKey) {
            $areaConfig = (array) ($config['areas'][$areaKey] ?? []);
            $references = $this->loadAreaReferencesFromDatabase($areaKey, $areaConfig, $limit);

            if (count($references) < $limit) {
                $references = $this->mergeReferences(
                    $references,
                    $this->loadAreaReferencesFromJsonFallback($areaKey, $areaConfig, $limit),
                    $limit,
                );
            }

            $bank[$areaKey] = $references;
        }

        return $bank;
    }

    /**
     * @param array<string, mixed> $areaConfig
     * @return array<int, array<string, mixed>>
     */
    private function loadAreaReferencesFromDatabase(string $areaKey, array $areaConfig, int $limit): array
    {
        if ($limit <= 0) {
            return [];
        }

        try {
            if (!Schema::hasTable('questions')) {
                return [];
            }

            $needles = $this->areaSearchNeedles($areaKey, $areaConfig, false);
            if ($needles === []) {
                return [];
            }

            return Question::query()
                ->with('source')
                ->select([
                    'id',
                    'question_source_id',
                    'area',
                    'tema',
                    'enunciado',
                    'comentario',
                    'gabarito',
                    'comment_source',
                    'origin',
                    'study_category',
                ])
                ->where(function ($query): void {
                    $query
                        ->where('study_category', 'revalida')
                        ->orWhereNull('study_category')
                        ->orWhereRaw("TRIM(COALESCE(study_category, '')) = ''");
                })
                ->where(function ($query) use ($needles): void {
                    foreach ($needles as $needle) {
                        $query->orWhereRaw('LOWER(COALESCE(area, \'\')) LIKE ?', ['%' . Str::lower($needle) . '%']);
                    }
                })
                ->orderByRaw("CASE WHEN origin = 'official_verbatim' THEN 0 WHEN LOWER(COALESCE(comment_source, '')) = 'official' THEN 1 ELSE 2 END")
                ->orderByDesc('id')
                ->limit($limit)
                ->get()
                ->map(fn (Question $question): ?array => $this->mapQuestionModelToReference($question))
                ->filter()
                ->values()
                ->all();
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * @param array<string, mixed> $areaConfig
     * @return array<int, array<string, mixed>>
     */
    private function loadAreaReferencesFromJsonFallback(string $areaKey, array $areaConfig, int $limit): array
    {
        if ($limit <= 0) {
            return [];
        }

        $paths = [
            base_path('storage/imports/questions.for-rewrite.sample200.json'),
            base_path('storage/imports/questions.json'),
        ];

        $normalizedNeedles = $this->areaSearchNeedles($areaKey, $areaConfig, true);
        $references = [];

        foreach ($paths as $path) {
            if (!is_file($path)) {
                continue;
            }

            $size = @filesize($path);
            if ($size !== false && $size > 15_000_000) {
                continue;
            }

            $decoded = json_decode((string) file_get_contents($path), true);
            if (!is_array($decoded)) {
                continue;
            }

            foreach ($decoded as $index => $item) {
                if (!is_array($item)) {
                    continue;
                }

                $area = (string) ($item['area'] ?? '');
                if (!$this->matchesAreaReference($area, $normalizedNeedles)) {
                    continue;
                }

                $reference = $this->mapArrayQuestionToReference(
                    $item,
                    'file:' . basename($path) . '#' . ($index + 1),
                );

                if ($reference === null) {
                    continue;
                }

                $references = $this->mergeReferences($references, [$reference], $limit);
                if (count($references) >= $limit) {
                    break 2;
                }
            }
        }

        return $references;
    }

    /**
     * @param array<int, array<string, mixed>> $references
     * @return array<string, mixed>
     */
    private function analyzeTopicCoverage(string $topic, array $references): array
    {
        $topicTokens = $this->extractMeaningfulTokens($topic);
        $normalizedTopic = $this->normalizeText($topic);
        $matches = [];

        foreach ($references as $reference) {
            $referenceTokens = (array) ($reference['tokens'] ?? []);
            $tokenHits = array_values(array_intersect($topicTokens, $referenceTokens));
            $score = count($tokenHits);

            $searchBlob = (string) ($reference['search_blob'] ?? '');
            if ($normalizedTopic !== '' && str_contains($searchBlob, $normalizedTopic)) {
                $score += 4;
            }

            if ($score <= 0) {
                continue;
            }

            $matches[] = [
                'score' => $score,
                'reference' => $reference,
            ];
        }

        usort($matches, static fn (array $left, array $right): int => $right['score'] <=> $left['score']);

        $examples = [];
        foreach (array_slice($matches, 0, 2) as $match) {
            $examples[] = $this->formatReferenceExample($match['reference']);
        }

        $matchCount = count($matches);
        if ($matchCount === 0) {
            return [
                'status' => 'sem_cobertura',
                'note' => 'Sem referência direta no banco; usar IA para preencher a lacuna com segurança técnica.',
                'examples' => [],
            ];
        }

        if ($matchCount === 1) {
            return [
                'status' => 'leve',
                'note' => 'Há pouca cobertura próxima no banco; variar o caso e completar a lacuna sem copiar.',
                'examples' => $examples,
            ];
        }

        return [
            'status' => 'boa',
            'note' => 'Há boa cobertura no banco; manter estilo oficial sem repetir enunciados ou núcleo decisório.',
            'examples' => $examples,
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $chunk
     * @return array<string, int>
     */
    private function summarizeCoverage(array $chunk): array
    {
        $summary = [
            'boa' => 0,
            'leve' => 0,
            'sem_cobertura' => 0,
        ];

        foreach ($chunk as $item) {
            $status = (string) ($item['cobertura_banco'] ?? 'sem_cobertura');
            if (!array_key_exists($status, $summary)) {
                $status = 'sem_cobertura';
            }
            $summary[$status]++;
        }

        return $summary;
    }

    /**
     * @param array<int, array<string, mixed>> $chunk
     * @return array<int, array<string, mixed>>
     */
    private function collectBatchReferenceExamples(array $chunk, int $limit): array
    {
        if ($limit <= 0) {
            return [];
        }

        $examples = [];
        $seen = [];

        foreach ($chunk as $item) {
            foreach ((array) ($item['referencias_banco'] ?? []) as $reference) {
                $id = (string) ($reference['id'] ?? '');
                if ($id === '' || isset($seen[$id])) {
                    continue;
                }

                $seen[$id] = true;
                $examples[] = $reference;

                if (count($examples) >= $limit) {
                    return $examples;
                }
            }
        }

        return $examples;
    }

    /**
     * @param array<string, mixed> $reference
     * @return array<string, mixed>
     */
    private function formatReferenceExample(array $reference): array
    {
        return [
            'id' => $reference['id'] ?? null,
            'area' => $reference['area'] ?? 'Área não informada',
            'tema' => $reference['tema'] ?? 'Tema não informado',
            'fonte' => $reference['fonte'] ?? 'Banco interno Revalida',
            'origin' => $reference['origin'] ?? 'desconhecida',
            'enunciado_resumo' => $reference['enunciado_resumo'] ?? 'Sem resumo disponível',
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $existing
     * @param array<int, array<string, mixed>> $incoming
     * @return array<int, array<string, mixed>>
     */
    private function mergeReferences(array $existing, array $incoming, int $limit): array
    {
        $merged = [];
        $seen = [];

        foreach (array_merge($existing, $incoming) as $reference) {
            $id = (string) ($reference['id'] ?? '');
            if ($id === '') {
                continue;
            }

            if (isset($seen[$id])) {
                continue;
            }

            $seen[$id] = true;
            $merged[] = $reference;

            if (count($merged) >= $limit) {
                break;
            }
        }

        return $merged;
    }

    /**
     * @param array<string, mixed> $areaConfig
     * @return string[]
     */
    private function areaSearchNeedles(string $areaKey, array $areaConfig, bool $normalized): array
    {
        $values = array_merge(
            [$areaKey, (string) ($areaConfig['label'] ?? '')],
            array_map(static fn (mixed $value): string => (string) $value, (array) ($areaConfig['aliases'] ?? [])),
        );

        $needles = [];
        foreach ($values as $value) {
            $prepared = $normalized ? $this->normalizeText($value) : trim($value);
            if (strlen($prepared) < 3) {
                continue;
            }

            $needles[$prepared] = true;
        }

        return array_keys($needles);
    }

    /**
     * @param string[] $normalizedNeedles
     */
    private function matchesAreaReference(string $area, array $normalizedNeedles): bool
    {
        $normalizedArea = $this->normalizeText($area);
        foreach ($normalizedNeedles as $needle) {
            if ($needle !== '' && str_contains($normalizedArea, $needle)) {
                return true;
            }
        }

        return false;
    }

    private function mapQuestionModelToReference(Question $question): ?array
    {
        return $this->buildReferencePayload(
            id: 'db:' . $question->id,
            area: (string) ($question->area ?? ''),
            tema: (string) ($question->tema ?? ''),
            enunciado: (string) ($question->enunciado ?? ''),
            comentario: (string) ($question->comentario ?? ''),
            gabarito: (string) ($question->gabarito ?? ''),
            origin: (string) ($question->origin ?? ''),
            fonte: $this->buildSourceLabelFromModel($question),
        );
    }

    /**
     * @param array<string, mixed> $item
     */
    private function mapArrayQuestionToReference(array $item, string $id): ?array
    {
        return $this->buildReferencePayload(
            id: $id,
            area: (string) ($item['area'] ?? ''),
            tema: (string) ($item['tema'] ?? ''),
            enunciado: (string) ($item['enunciado'] ?? ''),
            comentario: (string) ($item['comentario'] ?? ''),
            gabarito: (string) ($item['gabarito'] ?? ''),
            origin: (string) ($item['origin'] ?? 'arquivo_local'),
            fonte: (string) ($item['reference'] ?? 'Arquivo local de questões'),
        );
    }

    private function buildSourceLabelFromModel(Question $question): string
    {
        $source = $question->source;
        $parts = [];

        foreach ([
            $source?->exam,
            $source?->year ? (string) $source->year : null,
            $source?->institution,
            $source?->name,
        ] as $part) {
            $value = trim((string) ($part ?? ''));
            if ($value !== '') {
                $parts[$value] = true;
            }
        }

        return $parts !== [] ? implode(' | ', array_keys($parts)) : 'Banco interno Revalida';
    }

    private function buildReferencePayload(
        string $id,
        string $area,
        string $tema,
        string $enunciado,
        string $comentario,
        string $gabarito,
        string $origin,
        string $fonte,
    ): ?array {
        $enunciado = trim($enunciado);
        if ($enunciado === '') {
            return null;
        }

        $tema = trim($tema);
        $area = trim($area);
        $comentario = trim($comentario);

        return [
            'id' => $id,
            'area' => $area !== '' ? $area : 'Área não informada',
            'tema' => $tema !== '' ? $tema : 'Tema não informado',
            'enunciado_resumo' => $this->excerpt($enunciado, 180),
            'gabarito' => trim($gabarito),
            'origin' => trim($origin) !== '' ? trim($origin) : 'desconhecida',
            'fonte' => trim($fonte) !== '' ? trim($fonte) : 'Banco interno Revalida',
            'tokens' => $this->extractMeaningfulTokens($area . ' ' . $tema . ' ' . $enunciado),
            'search_blob' => $this->normalizeText($area . ' ' . $tema . ' ' . $enunciado . ' ' . $comentario),
        ];
    }

    /**
     * @return string[]
     */
    private function extractMeaningfulTokens(string $text): array
    {
        $normalized = $this->normalizeText($text);
        $parts = preg_split('/[^a-z0-9]+/', $normalized) ?: [];
        $stopwords = [
            'a', 'ao', 'aos', 'as', 'com', 'da', 'das', 'de', 'do', 'dos', 'e',
            'em', 'na', 'nas', 'no', 'nos', 'o', 'os', 'ou', 'para', 'por', 'sus',
            'uma', 'um',
        ];

        $tokens = [];
        foreach ($parts as $part) {
            if ($part === '' || strlen($part) < 4 || in_array($part, $stopwords, true)) {
                continue;
            }

            $tokens[$part] = true;
        }

        return array_keys($tokens);
    }

    private function coverageStatusLabel(string $status): string
    {
        return match ($status) {
            'boa' => 'Boa',
            'leve' => 'Leve',
            default => 'Sem cobertura direta',
        };
    }

    private function excerpt(string $text, int $limit): string
    {
        return trim(Str::limit(preg_replace('/\s+/', ' ', trim($text)) ?? '', $limit, '...'));
    }

    private function toRelativeBasePath(string $absolutePath): string
    {
        $base = rtrim(base_path(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
        if (str_starts_with($absolutePath, $base)) {
            return substr($absolutePath, strlen($base));
        }

        return $absolutePath;
    }

    private function normalizeText(string $value): string
    {
        $text = trim($value);
        if ($text === '') {
            return '';
        }

        $ascii = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text);
        $normalized = $ascii !== false ? $ascii : $text;

        return Str::lower($normalized);
    }
}
