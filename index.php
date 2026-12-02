<?php
session_start();

const ROUND_POINTS = [1 => 25, 2 => 30, 3 => 35];

function h($value) {
    return htmlspecialchars((string)$value, ENT_QUOTES, 'UTF-8');
}

function redirect_home() {
    header('Location: index.php');
    exit;
}

function make_pairings(array $players, array $history): array {
    // Agrupar por puntuación acumulada (de mayor a menor).
    $groups = [];
    foreach ($players as $id => $player) {
        $groups[$player['total']][] = $id;
    }
    krsort($groups, SORT_NUMERIC);

    $pairs = [];
    $byes = [];
    $waiting = [];

    foreach ($groups as $score => $ids) {
        shuffle($ids);
        // Intentar evitar rivales anteriores intercambiando contrincantes.
        while (count($ids) >= 2) {
            $first = array_shift($ids);
            $chosenIndex = null;

            foreach ($ids as $i => $candidate) {
                $key = pair_key($first, $candidate);
                if (!isset($history[$key])) {
                    $chosenIndex = $i;
                    break;
                }
            }

            if ($chosenIndex === null) {
                $chosenIndex = 0;
            }

            $second = $ids[$chosenIndex];
            array_splice($ids, $chosenIndex, 1);
            $pairs[] = ['p1' => $first, 'p2' => $second, 'winner' => null];
        }

        if (count($ids) === 1) {
            $waiting[] = $ids[0];
        }
    }

    // Intentar emparejar sobrantes de grupos distintos antes de dar un descanso.
    shuffle($waiting);
    while (count($waiting) >= 2) {
        $first = array_shift($waiting);
        $chosenIndex = null;
        foreach ($waiting as $i => $candidate) {
            if (!isset($history[pair_key($first, $candidate)])) {
                $chosenIndex = $i;
                break;
            }
        }
        if ($chosenIndex === null) $chosenIndex = 0;
        $second = $waiting[$chosenIndex];
        array_splice($waiting, $chosenIndex, 1);
        $pairs[] = ['p1' => $first, 'p2' => $second, 'winner' => null];
    }

    if (count($waiting) === 1) {
        $byes[] = $waiting[0];
    }

    shuffle($pairs);
    return ['pairs' => $pairs, 'byes' => $byes];
}

function pair_key($a, $b): string {
    $ids = [$a, $b];
    sort($ids, SORT_STRING);
    return implode('|', $ids);
}

if (!isset($_SESSION['tournament'])) {
    $_SESSION['tournament'] = null;
}

$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';

    if ($action === 'create') {
        $count = filter_var($_POST['count'] ?? null, FILTER_VALIDATE_INT);
        $names = $_POST['names'] ?? [];

        if (!$count || $count < 2 || $count > 64) {
            $error = 'Introduce entre 2 y 64 jugadores.';
        } elseif (!is_array($names) || count($names) !== $count) {
            $error = 'Faltan nombres de jugadores.';
        } else {
            $players = [];
            $seen = [];
            foreach ($names as $i => $rawName) {
                $name = trim((string)$rawName);
                if ($name === '') {
                    $error = 'Todos los jugadores deben tener un nombre.';
                    break;
                }
                $normalized = mb_strtolower($name, 'UTF-8');
                if (isset($seen[$normalized])) {
                    $error = 'Los nombres deben ser diferentes.';
                    break;
                }
                $seen[$normalized] = true;
                $id = 'p' . ($i + 1);
                $players[$id] = [
                    'name' => $name,
                    'total' => 0,
                    'rounds' => [1 => 0, 2 => 0, 3 => 0],
                    'wins' => 0,
                    'losses' => 0,
                    'byes' => 0
                ];
            }

            if ($error === '') {
                $draw = make_pairings($players, []);
                $_SESSION['tournament'] = [
                    'players' => $players,
                    'round' => 1,
                    'rounds' => [
                        1 => ['pairs' => $draw['pairs'], 'byes' => $draw['byes'], 'completed' => false]
                    ],
                    'history' => [],
                    'finished' => false
                ];
                redirect_home();
            }
        }
    }

    if ($action === 'results' && is_array($_SESSION['tournament'])) {
        $t = &$_SESSION['tournament'];
        $round = (int)$t['round'];
        $roundData = &$t['rounds'][$round];
        $winners = $_POST['winner'] ?? [];
        $valid = true;

        foreach ($roundData['pairs'] as $i => $pair) {
            $winner = $winners[$i] ?? '';
            if ($winner !== $pair['p1'] && $winner !== $pair['p2']) {
                $valid = false;
                break;
            }
        }

        if (!$valid) {
            $error = 'Selecciona un ganador en todas las partidas.';
        } else {
            foreach ($roundData['pairs'] as $i => &$pair) {
                $winner = $winners[$i];
                $loser = ($winner === $pair['p1']) ? $pair['p2'] : $pair['p1'];
                $pair['winner'] = $winner;

                $t['players'][$winner]['rounds'][$round] = ROUND_POINTS[$round];
                $t['players'][$winner]['total'] += ROUND_POINTS[$round];
                $t['players'][$winner]['wins']++;

                $t['players'][$loser]['rounds'][$round] = 0;
                $t['players'][$loser]['losses']++;

                $t['history'][pair_key($pair['p1'], $pair['p2'])] = true;
            }
            unset($pair);

            foreach ($roundData['byes'] as $byeId) {
                $t['players'][$byeId]['byes']++;
                // El descanso avanza, pero no concede puntos.
            }

            $roundData['completed'] = true;

            if ($round >= 3) {
                $t['finished'] = true;
            } else {
                $nextRound = $round + 1;
                $draw = make_pairings($t['players'], $t['history']);
                $t['round'] = $nextRound;
                $t['rounds'][$nextRound] = [
                    'pairs' => $draw['pairs'],
                    'byes' => $draw['byes'],
                    'completed' => false
                ];
            }
            redirect_home();
        }
    }

    if ($action === 'reset') {
        $_SESSION['tournament'] = null;
        redirect_home();
    }
}

$t = $_SESSION['tournament'];
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>OPCG Tournament Manager</title>
    <link rel="stylesheet" href="style.css">
    <script defer src="app.js"></script>
</head>
<body>
<header class="topbar">
    <div class="brand-mark">OP</div>
    <div>
        <div class="brand-title">OPCG TOURNAMENT MANAGER</div>
        <div class="brand-subtitle">Gestión de torneos · One Piece Card Game</div>
    </div>
</header>

<main class="container">
    <?php if ($error): ?>
        <div class="alert"><?= h($error) ?></div>
    <?php endif; ?>

    <?php if (!$t): ?>
        <section class="panel hero">
            <span class="eyebrow">NUEVO TORNEO</span>
            <h1>Prepara tu torneo</h1>
            <p class="muted">Indica cuántas personas van a jugar y añade sus nombres. El sistema organizará tres rondas.</p>
            <form method="post" id="createForm">
                <input type="hidden" name="action" value="create">
                <label for="count">Número de jugadores</label>
                <div class="count-row">
                    <input type="number" id="count" name="count" min="2" max="64" value="7" required>
                    <button type="button" class="button secondary" id="generateFields">Crear campos</button>
                </div>
                <div id="nameFields" class="name-grid">
                    <?php for ($i = 1; $i <= 7; $i++): ?>
                        <label class="name-field">Jugador <?= $i ?>
                            <input name="names[]" type="text" maxlength="40" placeholder="Nombre del jugador <?= $i ?>" required>
                        </label>
                    <?php endfor; ?>
                </div>
                <button class="button primary full" type="submit">Crear torneo y sortear Ronda 1</button>
            </form>
        </section>
        <section class="rules-grid">
            <article class="rule-card"><strong>R1</strong><span>Victoria: 25 puntos</span></article>
            <article class="rule-card"><strong>R2</strong><span>Victoria: 30 puntos</span></article>
            <article class="rule-card"><strong>R3</strong><span>Victoria: 35 puntos</span></article>
        </section>
    <?php else: ?>
        <section class="dashboard-head">
            <div>
                <span class="eyebrow">TORNEO EN CURSO</span>
                <h1><?= $t['finished'] ? 'Torneo finalizado' : 'Ronda ' . (int)$t['round'] ?></h1>
                <p class="muted"><?= count($t['players']) ?> jugadores · 3 rondas · Emparejamientos aleatorios por puntuación</p>
            </div>
            <form method="post" onsubmit="return confirm('¿Seguro que quieres borrar este torneo y empezar de nuevo?');">
                <input type="hidden" name="action" value="reset">
                <button class="button secondary" type="submit">Nuevo torneo</button>
            </form>
        </section>

        <section class="panel">
            <div class="section-title">
                <div>
                    <span class="eyebrow">EMPAREJAMIENTOS</span>
                    <h2><?= $t['finished'] ? 'Resultados de las rondas' : 'Ronda ' . (int)$t['round'] ?></h2>
                </div>
                <?php if (!$t['finished']): ?>
                    <span class="pill">Victoria: <?= ROUND_POINTS[$t['round']] ?> puntos</span>
                <?php endif; ?>
            </div>

            <?php foreach ($t['rounds'] as $r => $roundData): ?>
                <div class="round-block">
                    <h3>Ronda <?= (int)$r ?> <span class="round-points"><?= ROUND_POINTS[$r] ?> pts por victoria</span></h3>
                    <?php if (!$roundData['pairs'] && !$roundData['byes']): ?>
                        <p class="muted">No hay partidas en esta ronda.</p>
                    <?php endif; ?>

                    <?php foreach ($roundData['pairs'] as $i => $pair): ?>
                        <div class="match-card">
                            <div class="match-number">PARTIDA <?= $i + 1 ?></div>
                            <div class="versus">
                                <span class="<?= $pair['winner'] === $pair['p1'] ? 'winner' : '' ?>"><?= h($t['players'][$pair['p1']]['name']) ?></span>
                                <b>VS</b>
                                <span class="<?= $pair['winner'] === $pair['p2'] ? 'winner' : '' ?>"><?= h($t['players'][$pair['p2']]['name']) ?></span>
                            </div>
                            <?php if ($pair['winner']): ?>
                                <div class="result-label">Ganador: <?= h($t['players'][$pair['winner']]['name']) ?> · +<?= ROUND_POINTS[$r] ?> puntos</div>
                            <?php elseif (!$t['finished'] && (int)$t['round'] === (int)$r): ?>
                                <div class="result-label pending">Resultado pendiente</div>
                            <?php endif; ?>
                        </div>
                    <?php endforeach; ?>

                    <?php foreach ($roundData['byes'] as $byeId): ?>
                        <div class="bye-card">
                            <span class="bye-icon">↗</span>
                            <div><strong><?= h($t['players'][$byeId]['name']) ?></strong><small>Pasa de ronda por descanso · 0 puntos</small></div>
                        </div>
                    <?php endforeach; ?>
                </div>
            <?php endforeach; ?>

            <?php if (!$t['finished']): ?>
                <?php $current = $t['rounds'][$t['round']]; ?>
                <form method="post" class="results-form">
                    <input type="hidden" name="action" value="results">
                    <h3>Indica quién ha ganado</h3>
                    <p class="muted small">Selecciona un ganador en cada partida para guardar los resultados y generar la siguiente ronda.</p>
                    <?php foreach ($current['pairs'] as $i => $pair): ?>
                        <fieldset class="winner-select">
                            <legend>Partida <?= $i + 1 ?></legend>
                            <label><input type="radio" name="winner[<?= $i ?>]" value="<?= h($pair['p1']) ?>" required>
                                <?= h($t['players'][$pair['p1']]['name']) ?> ha ganado</label>
                            <label><input type="radio" name="winner[<?= $i ?>]" value="<?= h($pair['p2']) ?>" required>
                                <?= h($t['players'][$pair['p2']]['name']) ?> ha ganado</label>
                        </fieldset>
                    <?php endforeach; ?>
                    <?php if (!$current['pairs']): ?>
                        <p class="muted">No hay resultados que introducir. Puedes avanzar la ronda.</p>
                    <?php endif; ?>
                    <button class="button primary full" type="submit">Guardar resultados<?= $t['round'] < 3 ? ' y generar Ronda ' . ($t['round'] + 1) : ' y finalizar torneo' ?></button>
                </form>
            <?php endif; ?>
        </section>

        <section class="panel">
            <div class="section-title">
                <div><span class="eyebrow">CLASIFICACIÓN</span><h2><?= $t['finished'] ? 'Ranking final' : 'Puntuación actual' ?></h2></div>
            </div>
            <?php
                $ranking = $t['players'];
                uasort($ranking, function($a, $b) {
                    if ($a['total'] !== $b['total']) return $b['total'] <=> $a['total'];
                    if ($a['wins'] !== $b['wins']) return $b['wins'] <=> $a['wins'];
                    return strcasecmp($a['name'], $b['name']);
                });
            ?>
            <div class="table-wrap">
                <table>
                    <thead><tr><th>#</th><th>Jugador</th><th>R1</th><th>R2</th><th>R3</th><th>Total</th></tr></thead>
                    <tbody>
                    <?php $position = 1; foreach ($ranking as $player): ?>
                        <tr>
                            <td><?= $position++ ?></td>
                            <td class="player-name"><?= h($player['name']) ?></td>
                            <td><?= $player['rounds'][1] ?></td>
                            <td><?= $player['rounds'][2] ?></td>
                            <td><?= $player['rounds'][3] ?></td>
                            <td class="total-points"><?= $player['total'] ?></td>
                        </tr>
                    <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
            <p class="footnote">En caso de empate, se ordena primero por número de victorias y después alfabéticamente. Los descansos no otorgan puntos.</p>
        </section>
    <?php endif; ?>
    <footer>OPCG Tournament Manager · Herramienta independiente para organizar partidas</footer>
</main>
</body>
</html>
