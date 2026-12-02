const $ = id => document.getElementById(id);
let tournament = null;

function getAutomaticRounds(count) {
  if (count <= 8) return 3;
  if (count <= 16) return 4;
  if (count <= 32) return 5;
  return 6;
}

function buildNameFields() {
  const count = Number.parseInt($('count').value, 10);
  if (!Number.isInteger(count) || count < 2 || count > 64) {
    $('setupError').textContent = 'Elige entre 2 y 64 jugadores.';
    return;
  }
  $('setupError').textContent = '';

  const r = getAutomaticRounds(count);
  $('roundsInfo').textContent = `Número de rondas calculado automáticamente: ${r} rondas (${count} jugadores)`;

  const old = [...$('nameFields').querySelectorAll('input')].map(x => x.value);
  $('nameFields').innerHTML = '';
  for (let i = 0; i < count; i++) {
    const label = document.createElement('label');
    label.className = 'name-field';
    label.textContent = `Jugador ${i + 1}`;
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 40;
    input.placeholder = `Nombre del jugador ${i + 1}`;
    input.value = old[i] || '';
    label.appendChild(input);
    $('nameFields').appendChild(label);
  }
}

function shuffle(array) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pairKey(a, b) {
  return [a, b].sort().join('|');
}

function makeSwissPairings(players, history, round) {
  let ids = shuffle(Object.keys(players));
  if (round > 1) {
    ids.sort((a, b) => players[b].points - players[a].points);
  }

  const byes = [];
  let workingPool = [...ids];

  if (workingPool.length % 2 !== 0) {
    const eligible = [...workingPool]
      .map(id => ({ id, ...players[id] }))
      .sort((a, b) => a.byes - b.byes || a.points - b.points);
    const chosenId = eligible[0].id;
    byes.push(chosenId);
    workingPool = workingPool.filter(id => id !== chosenId);
  }

  function solve(pool) {
    if (pool.length === 0) return [];
    const first = pool[0];
    const rest = pool.slice(1);

    const candidates = [...rest].sort((x, y) => {
      const repX = history.has(pairKey(first, x)) ? 1 : 0;
      const repY = history.has(pairKey(first, y)) ? 1 : 0;
      if (repX !== repY) return repX - repY;
      return Math.abs(players[first].points - players[x].points) - Math.abs(players[first].points - players[y].points);
    });

    for (const candidate of candidates) {
      const nextPool = rest.filter(id => id !== candidate);
      const subResult = solve(nextPool);
      if (subResult !== null) {
        return [{ p1: first, p2: candidate, score1: null, score2: null }, ...subResult];
      }
    }
    return null;
  }

  const pairs = solve(workingPool) || [];
  return { pairs, byes };
}

function startTournament() {
  const inputs = [...$('nameFields').querySelectorAll('input')];
  const names = inputs.map(x => x.value.trim());
  if (names.length < 2 || names.some(x => !x)) {
    $('setupError').textContent = 'Completa todos los nombres.';
    return;
  }
  if (new Set(names.map(x => x.toLocaleLowerCase('es'))).size !== names.length) {
    $('setupError').textContent = 'Los nombres deben ser diferentes.';
    return;
  }

  const count = names.length;
  const totalRounds = getAutomaticRounds(count);

  const players = {};
  names.forEach((name, i) => {
    const id = `p${i + 1}`;
    const roundScores = {};
    for (let r = 1; r <= totalRounds; r++) roundScores[r] = 0;
    players[id] = {
      name,
      points: 0,
      roundScores,
      opponents: [],
      hadBye: false,
      byes: 0
    };
  });

  tournament = {
    mode: 'swiss',
    players,
    totalRounds,
    round: 1,
    rounds: {},
    history: new Set(),
    finished: false
  };

  createRound(1);
  $('setup').hidden = true;
  $('tournament').hidden = false;
  render();
}

function createRound(round) {
  const draw = makeSwissPairings(tournament.players, tournament.history, round);
  tournament.round = round;
  tournament.rounds[round] = { pairs: draw.pairs, byes: draw.byes, completed: false };
  tournament.finished = false;
}

function submitResults(event) {
  event.preventDefault();
  const round = tournament.round;
  const data = tournament.rounds[round];

  const matchResults = [];
  for (let i = 0; i < data.pairs.length; i++) {
    const s1Input = $(`score-${i}-p1`);
    const s2Input = $(`score-${i}-p2`);
    const s1 = s1Input.value.trim() === '' ? -1 : Number.parseInt(s1Input.value, 10);
    const s2 = s2Input.value.trim() === '' ? -1 : Number.parseInt(s2Input.value, 10);

    if (Number.isNaN(s1) || Number.isNaN(s2) || (s1 !== 0 && s1 !== 1) || (s2 !== 0 && s2 !== 1)) {
      alert(`Introduce puntuaciones válidas en la partida ${i + 1}: ¡En el Torneo Suizo es estrictamente 1 (victoria) o 0 (derrota)!`);
      return;
    }
    matchResults.push({ s1, s2 });
  }

  data.pairs.forEach((pair, i) => {
    const { s1, s2 } = matchResults[i];
    pair.score1 = s1;
    pair.score2 = s2;

    tournament.players[pair.p1].points += s1;
    tournament.players[pair.p1].roundScores[round] = s1;
    tournament.players[pair.p1].opponents.push(pair.p2);

    tournament.players[pair.p2].points += s2;
    tournament.players[pair.p2].roundScores[round] = s2;
    tournament.players[pair.p2].opponents.push(pair.p1);

    tournament.history.add(pairKey(pair.p1, pair.p2));
  });

  data.byes.forEach(id => {
    tournament.players[id].hadBye = true;
    tournament.players[id].byes += 1;
    tournament.players[id].points += 1;
    tournament.players[id].roundScores[round] = 1;
  });

  data.completed = true;
  if (round === tournament.totalRounds) {
    tournament.finished = true;
  } else {
    createRound(round + 1);
  }
  render();
}

function getBuchholz(player) {
  return player.opponents.reduce((sum, oppId) => sum + tournament.players[oppId].points, 0);
}

function renderRoundHistory() {
  const container = $('roundHistory');
  container.innerHTML = '';
  Object.entries(tournament.rounds).forEach(([round, data]) => {
    const rNum = Number(round);
    const block = document.createElement('div');
    block.className = 'round-block';
    const title = document.createElement('h3');
    title.innerHTML = `Ronda ${round} <span class="round-points">Torneo Suizo (1 o 0 puntos)</span>`;
    block.appendChild(title);

    data.pairs.forEach((pair, i) => {
      const card = document.createElement('div');
      card.className = 'match-card';
      const n = document.createElement('div');
      n.className = 'match-number';
      n.textContent = `PARTIDA ${i + 1}`;
      const versus = document.createElement('div');
      versus.className = 'versus';
      const p1 = document.createElement('span');
      p1.textContent = tournament.players[pair.p1].name;
      const vs = document.createElement('b');
      vs.textContent = pair.score1 !== null ? `${pair.score1} - ${pair.score2}` : 'VS';
      const p2 = document.createElement('span');
      p2.textContent = tournament.players[pair.p2].name;
      
      if (pair.score1 !== null && pair.score1 > pair.score2) p1.className = 'winner';
      if (pair.score1 !== null && pair.score2 > pair.score1) p2.className = 'winner';

      versus.append(p1, vs, p2);
      card.append(n, versus);

      if (pair.score1 !== null) {
        const result = document.createElement('div');
        result.className = 'result-label';
        result.textContent = `Resultado: ${tournament.players[pair.p1].name} (${pair.score1}) - (${pair.score2}) ${tournament.players[pair.p2].name}`;
        card.appendChild(result);
      } else if (rNum === tournament.round) {
        const pending = document.createElement('div');
        pending.className = 'result-label pending';
        pending.textContent = 'Pendiente de introducir puntos';
        card.appendChild(pending);
      }
      block.appendChild(card);
    });

    data.byes.forEach(id => {
      const bye = document.createElement('div');
      bye.className = 'bye-card';
      bye.innerHTML = `<span class="bye-icon">↗</span><div><strong></strong><small>Descansa en esta ronda · +1 punto</small></div>`;
      bye.querySelector('strong').textContent = tournament.players[id].name;
      block.appendChild(bye);
    });
    container.appendChild(block);
  });
}

function renderScoreInputs() {
  const container = $('scoreInputs');
  container.innerHTML = '';
  const data = tournament.rounds[tournament.round];
  
  const wrapper = document.createElement('div');
  wrapper.className = 'score-inputs-container';

  data.pairs.forEach((pair, i) => {
    const group = document.createElement('div');
    group.className = 'score-match-group';
    
    const h4 = document.createElement('h4');
    h4.textContent = `Enfrentamiento ${i + 1}: ${tournament.players[pair.p1].name} vs ${tournament.players[pair.p2].name}`;
    group.appendChild(h4);

    const row = document.createElement('div');
    row.className = 'score-row-inputs';

    const field1 = document.createElement('div');
    field1.className = 'score-field';
    const label1 = document.createElement('label');
    label1.textContent = `Puntos de ${tournament.players[pair.p1].name} (1 o 0):`;
    const input1 = document.createElement('input');
    input1.type = 'number';
    input1.id = `score-${i}-p1`;
    input1.min = '0';
    input1.max = '1';
    input1.value = '';
    input1.placeholder = 'Ej: 1';
    field1.append(label1, input1);

    const field2 = document.createElement('div');
    field2.className = 'score-field';
    const label2 = document.createElement('label');
    label2.textContent = `Puntos de ${tournament.players[pair.p2].name} (1 o 0):`;
    const input2 = document.createElement('input');
    input2.type = 'number';
    input2.id = `score-${i}-p2`;
    input2.min = '0';
    input2.max = '1';
    input2.value = '';
    input2.placeholder = 'Ej: 0';
    field2.append(label2, input2);

    row.append(field1, field2);
    group.appendChild(row);
    wrapper.appendChild(group);
  });

  container.appendChild(wrapper);
}

function renderRanking() {
  const head = $('rankingHead');
  let headHtml = `<th>Puesto</th><th>Jugador</th><th>Puntos Totales</th><th>Desempate (Buchholz)</th>`;
  for (let r = 1; r <= tournament.totalRounds; r++) {
    headHtml += `<th>R${r}</th>`;
  }
  headHtml += `<th>%</th>`;
  head.innerHTML = headHtml;

  const completedRounds = Object.values(tournament.rounds).filter(r => r.completed).length;
  const maxPossiblePoints = completedRounds * 1;

  const body = $('rankingBody');
  body.innerHTML = '';
  const ranking = Object.entries(tournament.players).sort((a, b) => {
    if (b[1].points !== a[1].points) return b[1].points - a[1].points;
    const bhDiff = getBuchholz(b[1]) - getBuchholz(a[1]);
    if (bhDiff !== 0) return bhDiff;
    return a[1].name.localeCompare(b[1].name, 'es');
  });

  ranking.forEach(([id, p], i) => {
    const row = document.createElement('tr');
    
    const posCell = document.createElement('td');
    posCell.className = 'rank-pos';
    posCell.textContent = `${i + 1}º`;
    row.appendChild(posCell);

    const nameCell = document.createElement('td');
    nameCell.className = 'player-name';
    nameCell.textContent = p.name;
    row.appendChild(nameCell);

    const ptsCell = document.createElement('td');
    ptsCell.className = 'points-num';
    ptsCell.textContent = p.points;
    row.appendChild(ptsCell);

    const bhCell = document.createElement('td');
    bhCell.textContent = getBuchholz(p);
    row.appendChild(bhCell);

    for (let r = 1; r <= tournament.totalRounds; r++) {
      const rCell = document.createElement('td');
      rCell.textContent = p.roundScores[r];
      row.appendChild(rCell);
    }

    const pctCell = document.createElement('td');
    pctCell.className = 'pct-num';
    const pct = maxPossiblePoints > 0 ? ((p.points / maxPossiblePoints) * 100).toFixed(1) : '0.0';
    pctCell.textContent = `${pct}%`;
    row.appendChild(pctCell);

    body.appendChild(row);
  });
}

function render() {
  const round = tournament.round;

  $('roundTitle').textContent = tournament.finished ? 'Torneo finalizado' : `Ronda ${round} de ${tournament.totalRounds}`;
  $('matchesTitle').textContent = tournament.finished ? 'Resultados de las rondas' : `Ronda ${round}`;
  $('tournamentInfo').textContent = `${Object.keys(tournament.players).length} jugadores · ${tournament.totalRounds} rondas · Torneo Suizo (1 o 0)`;
  $('roundPoints').textContent = tournament.finished ? 'Finalizado' : 'Puntuación 1 o 0';
  $('resultsForm').hidden = tournament.finished;
  $('finishedMessage').hidden = !tournament.finished;
  $('rankingTitle').textContent = tournament.finished ? 'Clasificación final' : 'Clasificación actual';
  $('saveResults').textContent = round < tournament.totalRounds ? `Guardar resultados y generar Ronda ${round + 1}` : 'Guardar resultados y finalizar torneo';

  renderRoundHistory();
  if (!tournament.finished) renderScoreInputs();
  renderRanking();
}

$('generateFields').addEventListener('click', buildNameFields);
$('count').addEventListener('input', buildNameFields);
$('startTournament').addEventListener('click', startTournament);
$('resultsForm').addEventListener('submit', submitResults);
$('newTournament').addEventListener('click', () => {
  if (confirm('¿Seguro que quieres reiniciar el torneo actual?')) {
    tournament = null;
    $('tournament').hidden = true;
    $('setup').hidden = false;
    $('setupError').textContent = '';
    buildNameFields();
  }
});

buildNameFields();