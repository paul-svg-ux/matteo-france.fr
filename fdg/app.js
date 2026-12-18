'use strict';
/* Maquette 2 — feuille de garde en 3 étapes : présences, remplissage par glisser-déposer, impression + enregistrement.
   Données fictives, enregistrées dans le navigateur (localStorage). Aucun remplissage automatique. */
(() => {
  const CLE = 'fdg-maquette2-v1';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = graine => { let t = hash(String(graine)); return () => { t = (t + 0x6D2B79F5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
  const pct = x => Math.round(x * 100) + ' %';

  /* ---------- référentiel ---------- */
  const COMP = { ca_fpt: 'CA FPT', ca_fptl: 'CA FPTL', ca_epa: 'CA EPA', ca1: 'CA 1 équipe', sap: 'Éq. VSAV', cond_feu: 'Cond. feu', cond_epa: 'Cond. EPA', bat_ce: 'Chef BAT', bal_ce: 'Chef BAL', eq: 'Éq. BAT/BAL', reserve: 'Réserve' };
  const GRADES = ['SAP', 'CAP', 'CCH', 'SGT', 'SGC', 'ADJ', 'ADC', 'LT', 'CNE'];
  const RANG = { SAP: 0, CAP: 1, CCH: 2, SGT: 3, SGC: 3, ADJ: 4, ADC: 5, LT: 6, CNE: 7 };
  const ST_GARDE = ['Garde 24 h', 'Garde jour', 'Garde nuit'], ST_ABS = ['Congé', 'Syndicat', 'Stage', 'Maladie / AT'];

  // Postes de la feuille qui reçoivent un agent : cellule de la feuille d'origine, compétence exigée, famille.
  const POSTES = {};
  const poste = (id, cell, comp, fam, nom) => { POSTES[id] = { id, cell, comp, fam, nom }; };
  ['B', 'C', 'D'].forEach((c, i) => { const v = 'VSAV ' + (i + 1); poste(`VSAV${i + 1}.ca`, c + 12, 'ca1', 'san', v + ' · chef d’agrès'); poste(`VSAV${i + 1}.cond`, c + 13, 'ca1', 'san', v + ' · conducteur'); poste(`VSAV${i + 1}.eq`, c + 14, 'sap', 'san', v + ' · équipier'); });
  poste('VLM.cond', 'E12', 'ca1', 'vlm', 'VLM');
  poste('FPT.ca', 'C16', 'ca_fpt', 'inc', 'Chef d’agrès FPT'); poste('FPTL.ca', 'C17', 'ca_fptl', 'inc', 'Chef d’agrès FPTL'); poste('FPT.cond', 'C18', 'cond_feu', 'inc', 'Conducteur feu');
  poste('BAT.chef', 'C19', 'bat_ce', 'inc', 'Chef BAT'); poste('BAT.eq', 'C20', 'eq', 'inc', 'Équipier BAT'); poste('BAL.chef', 'C21', 'bal_ce', 'inc', 'Chef BAL'); poste('BAL.eq', 'C22', 'eq', 'inc', 'Équipier BAL');
  poste('EPA.ca', 'D17', 'ca_epa', 'inc', 'Chef d’agrès EPC'); poste('EPA.cond', 'D18', 'cond_epa', 'inc', 'Conducteur EPC');
  [1, 2, 3].forEach(i => poste('RES.' + i, null, 'reserve', 'res', 'Réserve ' + i));
  const posteParCell = Object.fromEntries(Object.values(POSTES).filter(p => p.cell).map(p => [p.cell, p]));
  // Listes de candidats affichées de part et d'autre de la feuille : [titre, compétence, famille]
  const LISTES_G = [['CA FPT', 'ca_fpt', 'inc'], ['CA FPTL', 'ca_fptl', 'inc'], ['CA EPA', 'ca_epa', 'inc'], ['Cond. feu', 'cond_feu', 'inc'], ['Cond. EPA', 'cond_epa', 'inc'], ['Chef BAT', 'bat_ce', 'inc'], ['Chef BAL', 'bal_ce', 'inc'], ['Éq. BAT / BAL', 'eq', 'inc']];
  const LISTES_D = [['VSAV · CA et conducteur', 'ca1', 'san'], ['VSAV · équipier', 'sap', 'san'], ['Cond. VLM', 'ca1', 'vlm'], ['Réserve', 'reserve', 'res']];

  /* ---------- dates ---------- */
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const numJour = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const plus = (s, j) => new Date((numJour(s) + j) * 864e5).toISOString().slice(0, 10);
  const sectionDeGarde = s => numJour(s) % 4 + 1;
  const aujourdhui = () => iso(new Date());
  const prochaineGarde = section => { let d = plus(aujourdhui(), 1); while (sectionDeGarde(d) !== section) d = plus(d, 1); return d; };
  const dateLongue = s => new Date(numJour(s) * 864e5).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const dateCourte = s => s.split('-').reverse().join('/');

  /* ---------- base d'agents fictive ---------- */
  const NOMS = 'MARTIN BERNARD THOMAS PETIT ROBERT RICHARD DURAND DUBOIS MOREAU LAURENT SIMON MICHEL LEFEBVRE LEROY ROUX DAVID BERTRAND MOREL FOURNIER GIRARD BONNET DUPONT LAMBERT FONTAINE ROUSSEAU VINCENT MULLER LEFEVRE FAURE ANDRE MERCIER BLANC GUERIN BOYER GARNIER CHEVALIER FRANCOIS LEGRAND GAUTHIER GARCIA PERRIN ROBIN CLEMENT MORIN NICOLAS HENRY ROUSSEL MATHIEU GAUTIER MASSON MARCHAND DUVAL DENIS DUMONT MARIE LEMAIRE NOEL MEYER DUFOUR MEUNIER BRUN BLANCHARD GIRAUD JOLY RIVIERE LUCAS BRUNET GAILLARD BARBIER ARNAUD MARTINEZ GERARD ROCHE RENARD SCHMITT ROY LEROUX COLIN VIDAL CARON PICARD ROGER FABRE AUBERT LEMOINE RENAUD DUMAS LACROIX OLIVIER PHILIPPE BOURGEOIS PIERRE BENOIT REY LECLERC PAYET ROLLAND LECLERCQ GUILLAUME LECOMTE LOPEZ JEAN DUPUY GUILLOT HUBERT BERGER CARPENTIER SANCHEZ DUPUIS MOULIN LOUIS DESCHAMPS HUET VASSEUR PEREZ BOUCHER FLEURY ROYER KLEIN JACQUET ADAM PARIS POIRIER MARTY AUBRY GUYOT CARRE CHARLES RENAULT CHARPENTIER MENARD MAILLARD BARON BERTIN BAILLY HERVE'.split(' ');
  function competences(grade, statut, r) {
    const c = new Set(['eq', 'sap']), p = x => r() < x, g = RANG[grade];
    if (g >= 3) c.add('ca1');
    if (g >= 2) { c.add('bat_ce'); if (p(.85)) c.add('bal_ce'); }
    if (statut === 'SPP') {
      if (g >= 5 || (g === 4 && p(.5))) c.add('ca_fpt');
      if (g === 6 || (g === 5 && p(.8)) || (g === 4 && p(.4))) c.add('ca_epa');
      if (g >= 4 || (grade === 'SGC' && p(.5))) c.add('ca_fptl');
      if (g >= 1 && g <= 5 && p(.55)) c.add('cond_feu');
      if (g >= 1 && g <= 5 && p(.35)) c.add('cond_epa');
      if (g >= 3 && p(.8)) c.add('reserve');
      if (grade === 'LT') c.delete('sap');
    } else {
      if (g === 4) c.add('ca_fptl');
      if (g === 2 && p(.5)) c.add('cond_feu');
      if (grade === 'SAP' && p(.34)) c.delete('eq');
    }
    return Object.keys(COMP).filter(k => c.has(k));
  }
  function semer() {
    const out = []; let n = 0;
    const SPP = 'LT ADC ADC ADC ADC ADC ADJ ADJ ADJ ADJ SGC SGC SGC SGC SGT SGT SGT CCH CCH CCH CAP CAP'.split(' '), SPV = 'ADJ SGT SGT CCH CCH CAP CAP SAP SAP SAP'.split(' ');
    const creer = (id, grade, statut, section, regime) => { const r = rng('a' + id), per = 40 + Math.floor(r() * 30); out.push({ id, nom: NOMS[n++], grade, statut, section, regime, comp: competences(grade, statut, r), h0: { per, san: statut === 'SPP' ? Math.round(per * (.1 + r() * .5)) : 0 } }); };
    for (let s = 1; s <= 4; s++) SPP.forEach((g, i) => creer(`s${s}p${i + 1}`, g, 'SPP', s, i % 3 !== 2 ? '24H' : '12H'));
    for (let k = 0; k < 3; k++) SPV.forEach((g, i) => creer(`v${k}${i}`, g, 'SPV', null, '12H'));
    return out;
  }

  /* ---------- état ---------- */
  let memoire = null;
  const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)); } catch (e) { return memoire; } };
  function initial() { const t = aujourdhui(); return { agents: semer(), section: sectionDeGarde(t), date: plus(t, 4), gardes: {}, etape: 1, seq: 1 }; }
  let etat = lire(); if (!etat || !etat.agents) etat = initial();
  let per = 'J';
  function sauver(redessiner = true) { memoire = etat; try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) { /* reste en mémoire */ } if (redessiner) rendre(); }

  const agent = id => etat.agents.find(a => a.id === id);
  const nomAff = a => a ? (a.grade + ' ' + a.nom).trim() : '';
  const cle = () => etat.section + '|' + etat.date;
  const titulaire = (a, section = etat.section) => a.statut === 'SPP' && a.section === section;
  function garde() {
    const k = cle(); let g = etat.gardes[k];
    if (!g) g = etat.gardes[k] = { pres: {}, extras: [], aff: { J: {}, N: {} }, libre: { J: {}, N: {} }, enregistree: false };
    etat.agents.forEach(a => { if (titulaire(a) && !g.pres[a.id]) g.pres[a.id] = a.regime === '12H' ? 'Garde jour' : 'Garde 24 h'; });
    g.extras = g.extras.filter(id => { const a = agent(id); return a && !titulaire(a); });
    return g;
  }
  const presG = (g, a, p) => { const s = g.pres[a.id]; return s === 'Garde 24 h' || (p === 'J' && s === 'Garde jour') || (p === 'N' && s === 'Garde nuit'); };
  const present = (a, p) => presG(garde(), a, p);
  const titulaires = () => etat.agents.filter(a => titulaire(a));
  const extras = () => garde().extras.map(agent);
  const effectif = () => titulaires().concat(extras());
  const posteDe = (id, p) => { const aff = garde().aff[p]; const k = Object.keys(aff).find(x => aff[x] === id); return k ? POSTES[k] : null; };
  const groupe = a => titulaire(a) ? 0 : a.statut === 'SPP' ? 1 : 2;

  // Part de sanitaire d'un professionnel : périodes au VSAV / périodes de présence, sur l'historique de départ + les gardes enregistrées.
  function ratio(a, avecCourante = false) {
    let n = (a.h0 || {}).per || 0, san = (a.h0 || {}).san || 0; const kc = cle();
    for (const k in etat.gardes) {
      const g = etat.gardes[k]; if (k === kc ? !avecCourante : !g.enregistree) continue;
      if (!titulaire(a, +k.split('|')[0])) continue;
      for (const p of 'JN') if (presG(g, a, p)) { n++; const s = Object.keys(g.aff[p]).find(x => g.aff[p][x] === a.id); if (s && POSTES[s] && POSTES[s].fam === 'san') san++; }
    }
    return n ? san / n : 0;
  }
  const moyenne = avec => { const t = titulaires(); return t.length ? t.reduce((s, a) => s + ratio(a, avec), 0) / t.length : 0; };

  function affecter(p, slot, id) { const aff = garde().aff[p]; for (const k in aff) if (aff[k] === id) delete aff[k]; aff[slot] = id; }
  function nettoyer() { const g = garde(), ids = new Set(effectif().map(a => a.id)); for (const p of 'JN') for (const k in g.aff[p]) { const a = agent(g.aff[p][k]); if (!a || !ids.has(a.id) || !present(a, p)) delete g.aff[p][k]; } }

  /* ---------- la feuille, au format du classeur d'origine (colonnes A à H, lignes 1 à 28) ---------- */
  const FUSIONS = { A1: [5, 1], F1: [2, 1], C3: [2, 1], E3: [2, 1], A16: [2, 1], A17: [2, 1], A18: [2, 1], A19: [1, 2], A21: [1, 2], A23: [1, 2], B25: [2, 1], E25: [2, 1], G17: [1, 2], G25: [2, 1], G26: [2, 1], G27: [2, 2] };
  const etaler = (noms, n) => { const out = noms.slice(0, n); if (noms.length > n) out[n - 1] = noms.slice(n - 1).join(' / '); while (out.length < n) out.push(''); return out; };
  function plan(p) {
    const g = garde(), P = {}, lib = g.libre[p];
    const E = (c, t, cl = '') => { P[c] = { t, cl: 'eti ' + cl }; };          // étiquette fixe
    const A = (c, t, cl = '') => { P[c] = { t, cl: 'auto ' + cl, auto: c }; }; // valeur calculée
    const X = (c, cl = '') => { P[c] = { libre: c, cl }; };                    // saisie libre
    const nomSlot = s => nomAff(agent(g.aff[p][s]));
    const pres = effectif().filter(a => present(a, p)), abs = m => titulaires().filter(a => g.pres[a.id] === m).map(nomAff);
    const spp = pres.filter(a => a.statut === 'SPP').length, spv = pres.filter(a => a.statut === 'SPV').length;
    E('A1', `FEUILLE DE GARDE SECTION ${etat.section}         du`, 'p t1'); A('F1', dateCourte(etat.date), 'p t1'); E('H1', p === 'J' ? 'JOUR' : 'NUIT', 'p t1');
    A('H2', spp + spv, 't2'); E('G3', 'SPP', 'p'); E('H3', 'SPV', 'p');
    E('A4', 'CHEF DE GROUPE', 'p'); X('B4', 'g gras'); E('C4', 'OFFICIER DE GARDE', 'p'); X('D4', 'g gras'); E('E4', 'CHEF DE SECTION', 'p'); X('F4', 'g gras'); A('G4', spp, 'o t2'); A('H4', spv, 'o t2');
    E('A5', 'Conducteur VLO', 'p'); X('B5', 'g');
    E('C6', 'CONGES', 'p'); E('D6', 'SYNDICAT', 'p'); E('E6', 'STAGE', 'p'); E('F6', 'MALADES OU AT', 'p'); E('G6', 'SPV', 'p'); E('H6', 'SPP/ SPPV', 'p');
    [['C', 'Congé'], ['D', 'Syndicat'], ['E', 'Stage'], ['F', 'Maladie / AT']].forEach(([c, m]) => etaler(abs(m), 3).forEach((t, i) => A(c + (7 + i), t)));
    etaler(pres.filter(a => a.statut === 'SPV').map(nomAff), 6).forEach((t, i) => A('G' + (7 + i), t));
    etaler(pres.filter(a => groupe(a) === 1).map(nomAff), 6).forEach((t, i) => A('H' + (7 + i), t));
    E('A8', 'Csat jour', 'n'); X('B8', 'g'); E('A9', 'Csat nuit', 'n'); X('B9', 'g');
    E('B11', 'VSAV 769', 'p'); E('C11', 'VSAV 678', 'p'); E('D11', 'VSAV 685', 'p'); E('E11', 'VLM', 'p');
    E('A12', 'Chef d’Agrès', 'n'); E('A13', 'Conducteur', 'n'); E('A14', 'Equipier', 'n');
    E('G13', 'HYDRANT', 'p'); E('H13', 'REMPLACEMENT', 'p'); X('G14'); X('H14'); X('G15'); X('H15');
    E('A16', 'Chef d’Agrès FPT', 'r'); E('D16', 'EPC BEAL', 'p'); E('E16', 'VSR', 'p'); E('F16', 'DIVERS', 'p'); X('H16');
    E('A17', 'Chef d’Agrès FPTL', 'r'); X('E17'); X('F17'); E('G17', 'CONTENAIR-COUR', 'r'); A('H17', nomSlot('BAL.chef'));
    E('A18', 'Conducteur FEU', 'r'); X('E18'); X('F18'); A('H18', nomSlot('BAL.eq'));
    E('A19', 'BAT', 'n'); E('B19', 'Chef', 'n'); A('E19', nomSlot('BAT.eq')); A('F19', nomSlot('BAL.eq'));
    E('B20', 'Equipier', 'n'); E('G20', 'OPS DE GARDE', 'r gauche'); X('H20');
    E('A21', 'BAL', 'n'); E('B21', 'Chef', 'n'); E('G21', 'MAGASIN', 'r gauche'); X('H21');
    E('B22', 'Equipier', 'n'); E('G22', 'SMUR', 'r gauche'); X('H22'); E('G23', 'REMISE', 'r gauche'); X('H23'); E('G24', 'CADRE SPV', 'r gauche'); X('H24');
    E('A25', 'CHIMIE', 'r'); E('B25', 'NAUTIQUE', 'r'); E('D25', 'GMP', 'r'); E('E25', 'DIS/H', 'r'); E('G25', 'OFFICIER DE GARDE', 'p');
    A('G26', lib.D4 || '', 'gras'); P.G27 = { t: '', cl: '' };
    for (const r of [26, 27, 28]) for (const c of 'ABCDEF') X(c + r);
    Object.values(POSTES).forEach(s => { if (s.cell) P[s.cell] = { slot: s.id, cl: s.fam === 'inc' && s.cell[0] === 'D' ? 'g' : '' }; });
    return P;
  }
  function pion(a, p, slot) { return `<span class="pion" draggable="true" data-agent="${a.id}" data-de="${slot}" title="${esc(nomAff(a))} — glisser pour déplacer">${esc(nomAff(a))}</span><button class="x" data-act="retirer" data-slot="${slot}" title="Retirer de la feuille">×</button>`; }
  function feuilleHTML(p, edition) {
    const g = garde(), P = plan(p), couvert = new Set(); let h = `<table class="fg ${edition ? 'edition' : ''}"><colgroup>${[19.3, 21.4, 21, 20.6, 20.3, 21.4, 19, 27.3].map(w => `<col style="width:${(w / 170.3 * 100).toFixed(2)}%">`).join('')}</colgroup>`;
    for (let r = 1; r <= 28; r++) {
      h += `<tr class="l${r}">`;
      for (let ci = 0; ci < 8; ci++) {
        const c = 'ABCDEFGH'[ci] + r; if (couvert.has(c)) continue;
        const f = FUSIONS[c] || [1, 1], s = P[c];
        for (let i = 0; i < f[0]; i++) for (let j = 0; j < f[1]; j++) if (i || j) couvert.add('ABCDEFGH'[ci + i] + (r + j));
        const att = (f[0] > 1 ? ` colspan="${f[0]}"` : '') + (f[1] > 1 ? ` rowspan="${f[1]}"` : '');
        if (!s) { h += `<td class="v"${att}></td>`; continue; }
        if (s.slot) { const a = agent(g.aff[p][s.slot]); h += `<td class="slot ${s.cl}"${att} data-slot="${s.slot}" title="${esc(POSTES[s.slot].nom)} — ${COMP[POSTES[s.slot].comp]}">${a ? (edition ? pion(a, p, s.slot) : esc(nomAff(a))) : ''}</td>`; }
        else if (s.libre) h += `<td class="libre ${s.cl}"${att}>${edition ? `<input data-chg="libre" data-cell="${s.libre}" value="${esc(g.libre[p][s.libre] || '')}">` : esc(g.libre[p][s.libre] || '')}</td>`;
        else h += `<td class="${s.cl}"${att}${s.auto ? ` data-auto="${s.auto}"` : ''}>${esc(s.t)}</td>`;
      }
      h += '</tr>';
    }
    return h + '</table>';
  }

  /* ---------- étape 1 : présences ---------- */
  const optStatut = (liste, courant) => liste.map(s => `<option ${s === courant ? 'selected' : ''}>${s}</option>`).join('');
  function etape1() {
    const g = garde(), ligne = (a, liste, retirable) => {
      const s = g.pres[a.id], abs = !ST_GARDE.includes(s);
      return `<tr class="${abs ? 'abs' : ''}"><td class="nom">${esc(nomAff(a))}</td><td><span class="b b-${a.statut.toLowerCase()}">${a.statut}</span>${a.statut === 'SPP' ? `<span class="b">${a.section ? 'S' + a.section : 'sans section'}</span><span class="b">${a.regime}</span>` : ''}</td>
        <td><select class="st ${abs ? 'st-abs' : ''}" data-chg="pres" data-id="${a.id}">${optStatut(liste, s)}</select></td>
        <td class="comp">${a.comp.length ? a.comp.map(c => `<span>${COMP[c]}</span>`).join('') : '<em>⚠ aucune compétence — à renseigner dans ⚙ Agents</em>'}</td>
        <td>${retirable ? `<button class="lien" data-act="extra-suppr" data-id="${a.id}">retirer</button>` : ''}</td></tr>`;
    };
    const recherche = (type, lib) => `<div class="rech"><input type="search" id="rech-${type}" data-rech="${type}" placeholder="${lib} : taper les premières lettres du nom…" autocomplete="off"><div class="sugg" id="sugg-${type}"></div></div>`;
    const tit = titulaires(), ext = extras(), renf = ext.filter(a => a.statut === 'SPP'), spv = ext.filter(a => a.statut === 'SPV');
    const nb = p => effectif().filter(a => present(a, p)).length;
    const table = l => `<table class="pres"><tbody>${l}</tbody></table>`;
    return `<div class="resume"><div class="carte"><b>${nb('J')}</b>présents le jour</div><div class="carte"><b>${nb('N')}</b>présents la nuit</div><div class="carte"><b>${tit.filter(a => !ST_GARDE.includes(g.pres[a.id])).length}</b>absents de la section</div></div>
      <section class="carte"><h2>Professionnels de la section ${etat.section} <small>${tit.length} agents — liste fixe, modifiable dans ⚙ Agents</small></h2>${table(tit.map(a => ligne(a, ST_GARDE.concat(ST_ABS), false)).join(''))}</section>
      <div class="deux">
        <section class="carte"><h2>SPP en renfort <small>${renf.length}</small></h2>${recherche('SPP', 'Ajouter un SPP')}${table(renf.map(a => ligne(a, ST_GARDE, true)).join(''))}</section>
        <section class="carte"><h2>Volontaires <small>${spv.length}</small></h2>${recherche('SPV', 'Ajouter un SPV')}${table(spv.map(a => ligne(a, ST_GARDE, true)).join(''))}</section>
      </div>`;
  }
  function suggestions(type, texte) {
    const q = norm(texte), g = garde(), box = $('sugg-' + type); if (!box) return;
    if (!q) { box.innerHTML = ''; return; }
    const cand = etat.agents.filter(a => a.statut === type && !titulaire(a) && !g.extras.includes(a.id) && (norm(a.nom).startsWith(q) || norm(nomAff(a)).startsWith(q))).slice(0, 8);
    const existe = etat.agents.some(a => norm(a.nom) === q && a.statut === type);
    box.innerHTML = cand.map(a => `<button data-act="extra-ajout" data-id="${a.id}">${esc(nomAff(a))}<small>${a.statut}${a.section ? ' · section ' + a.section : ''}</small></button>`).join('')
      + (q.length >= 2 && !existe ? `<button class="creer" data-act="extra-creer" data-type="${type}" data-nom="${esc(q)}">+ Créer « ${esc(q)} » comme ${type} (saisie à la main)</button>` : '');
  }

  /* ---------- étape 2 : remplissage par glisser-déposer ---------- */
  function listeHTML([titre, comp, fam]) {
    const libres = effectif().filter(a => present(a, per) && a.comp.includes(comp) && !posteDe(a.id, per));
    const sens = fam === 'san' ? 1 : -1; // sanitaire : le moins chargé en haut ; incendie, EPA, VLM, réserve : le plus chargé en sanitaire en haut
    const tri = (x, y) => groupe(x) - groupe(y) || (groupe(x) === 0 ? sens * (ratio(x) - ratio(y)) : 0) || x.nom.localeCompare(y.nom);
    const NOMG = ['SPP', 'SPP renforts', 'SPV']; let courant = -1, h = '';
    libres.sort(tri).forEach(a => {
      const gr = groupe(a); if (gr !== courant) { courant = gr; h += `<div class="grp">${NOMG[gr]}</div>`; }
      h += `<div class="it g${gr}" draggable="true" data-agent="${a.id}" title="${esc(a.comp.map(c => COMP[c]).join(', '))}"><span>${esc(nomAff(a))}</span>${gr === 0 ? `<i>${pct(ratio(a))}</i>` : ''}</div>`;
    });
    return `<div class="liste fam-${fam}"><h3>${titre}<small>${libres.length}</small></h3><div class="corps">${h || '<div class="vide">personne</div>'}</div></div>`;
  }
  function controles() {
    const g = garde(), out = [];
    const vac = Object.values(POSTES).filter(s => s.cell && !g.aff[per][s.id]);
    if (vac.length) out.push(`<li class="avert"><span>▲</span>${vac.length} poste(s) vacant(s) : ${vac.map(s => esc(s.nom)).join(', ')}</li>`);
    effectif().forEach(a => { const j = posteDe(a.id, 'J'), n = posteDe(a.id, 'N'); if (a.statut === 'SPP' && j && n && j.fam === 'inc' && n.fam === 'san') out.push(`<li class="avert"><span>▲</span>${esc(nomAff(a))} : incendie le jour puis sanitaire la nuit</li>`); });
    const libres = effectif().filter(a => present(a, per) && !posteDe(a.id, per));
    if (libres.length) out.push(`<li class="info"><span>i</span>${libres.length} agent(s) présent(s) non placé(s)</li>`);
    return out.join('') || '<li class="ok"><span>✓</span>Tous les postes sont pourvus</li>';
  }
  function etape2() {
    const g = garde(), nbP = effectif().filter(a => present(a, per)).length;
    const res = [1, 2, 3].map(i => { const a = agent(g.aff[per]['RES.' + i]); return `<td class="slot" data-slot="RES.${i}" title="Réserve">${a ? pion(a, per, 'RES.' + i) : ''}</td>`; }).join('');
    return `<div class="outils">
        <span class="bascule"><button data-act="per" data-per="J" class="${per === 'J' ? 'actif' : ''}">Feuille de jour</button><button data-act="per" data-per="N" class="${per === 'N' ? 'actif' : ''}">Feuille de nuit</button></span>
        <span class="aide">${nbP} présents · glissez un nom sur la feuille : les cases possibles passent au vert. Pour retirer : ×, ou glisser le nom vers une liste.</span>
        <span class="pousse"></span>
        ${per === 'N' ? '<button data-act="copier" title="Recopie dans les cases vides de la nuit les agents du jour encore présents la nuit, ainsi que les saisies libres">Recopier le jour sur la nuit</button>' : ''}
        <button data-act="vider">Vider la feuille</button></div>
      <div class="atelier" id="atelier">
        <aside class="listes" data-zone="listes"><h2 class="tl">Incendie <small>le plus de sanitaire en haut</small></h2><div class="cols">${LISTES_G.map(listeHTML).join('')}</div></aside>
        <div class="centre">${feuilleHTML(per, true)}
          <table class="fg edition reserve"><tr><td class="eti r" style="width:22%">RÉSERVE <small>(hors feuille imprimée)</small></td>${res}</tr></table>
          <ul class="ctrl">${controles()}</ul></div>
        <aside class="listes" data-zone="listes"><h2 class="tl">Sanitaire <small>le moins de sanitaire en haut</small></h2><div class="cols une">${LISTES_D.slice(0, 2).map(listeHTML).join('')}</div>
          <h2 class="tl" style="margin-top:10px">Autres <small>le plus de sanitaire en haut</small></h2><div class="cols une">${LISTES_D.slice(2).map(listeHTML).join('')}</div></aside>
      </div>`;
  }

  /* ---------- étape 3 : impression et enregistrement ---------- */
  function repartitionHTML() {
    const t = titulaires().sort((x, y) => ratio(y, true) - ratio(x, true)), m = moyenne(true);
    return `<p class="note">Part des périodes de garde passées au VSAV, professionnels de la section ${etat.section}. Moyenne ${pct(m)} (trait noir). L'écart indiqué est l'effet de cette garde.</p>` + t.map(a => {
      const av = ratio(a), ap = ratio(a, true), d = ap - av;
      return `<div class="e-l"><span class="e-n">${esc(nomAff(a))}</span><span class="e-b"><i class="${ap > m + .05 ? 'haut' : ap < m - .05 ? 'bas' : ''}" style="width:${ap * 150}%"></i><em style="left:${m * 150}%"></em></span><span class="e-v">${pct(ap)}${Math.abs(d) > .0005 ? ` <small class="${d > 0 ? 'plus' : 'moins'}">${d > 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(1)}</small>` : ''}</span></div>`;
    }).join('');
  }
  function etape3() {
    const g = garde(), vac = p => Object.values(POSTES).filter(s => s.cell && !g.aff[p][s.id]).length;
    return `<div class="outils"><span class="etat ${g.enregistree ? 'oui' : 'non'}">${g.enregistree ? '✓ Garde enregistrée dans la base — les répartitions en tiennent compte' : 'Garde non enregistrée'}</span>
        <span class="aide">Postes vacants : ${vac('J')} le jour, ${vac('N')} la nuit</span><span class="pousse"></span>
        <button data-act="imprimer">Imprimer les feuilles jour et nuit</button>
        <button class="pr" data-act="enregistrer">${g.enregistree ? 'Enregistrer à nouveau' : 'Enregistrer dans la base'}</button>
        ${g.enregistree ? '<button data-act="suivante">Préparer la garde suivante ▶</button>' : ''}</div>
      <div class="fin"><div><section class="carte apercu">${feuilleHTML('J', false)}</section><section class="carte apercu">${feuilleHTML('N', false)}</section></div>
      <section class="carte"><h2>Répartition du sanitaire ${g.enregistree ? '' : '<small>si cette garde est enregistrée</small>'}</h2>${repartitionHTML()}</section></div>`;
  }

  /* ---------- paramétrage des agents ---------- */
  let filtre = '';
  function agentsLignes() {
    const q = norm(filtre), sel = (l, v, att) => `<select ${att}>${l.map(x => `<option ${String(x) === String(v) ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
    const l = etat.agents.filter(a => !q || norm(nomAff(a)).includes(q) || norm(a.statut + (a.section ? ' S' + a.section : '')).includes(q));
    return l.map(a => `<tr><td><input class="nom" data-chg="ag" data-champ="nom" data-id="${a.id}" value="${esc(a.nom)}" placeholder="NOM"></td>
      <td>${sel(GRADES, a.grade, `data-chg="ag" data-champ="grade" data-id="${a.id}"`)}</td><td>${sel(['SPP', 'SPV'], a.statut, `data-chg="ag" data-champ="statut" data-id="${a.id}"`)}</td>
      <td>${a.statut === 'SPP' ? sel(['—', 1, 2, 3, 4], a.section || '—', `data-chg="ag" data-champ="section" data-id="${a.id}"`) : ''}</td>
      <td>${a.statut === 'SPP' ? sel(['24H', '12H'], a.regime, `data-chg="ag" data-champ="regime" data-id="${a.id}"`) : ''}</td>
      <td class="cases">${Object.keys(COMP).map(c => `<label><input type="checkbox" data-chg="ag-comp" data-id="${a.id}" data-comp="${c}" ${a.comp.includes(c) ? 'checked' : ''}>${COMP[c]}</label>`).join('')}</td>
      <td><button class="lien" data-act="ag-suppr" data-id="${a.id}" title="Supprimer cet agent">supprimer</button></td></tr>`).join('') || '<tr><td colspan="7">Aucun agent ne correspond.</td></tr>';
  }
  function rendreAgents() { const c = $('dlg-agents').querySelector('.defile'), y = c.scrollTop; $('ag-corps').innerHTML = agentsLignes(); c.scrollTop = y; $('ag-nb').textContent = etat.agents.length + ' agents'; }

  /* ---------- rendu général ---------- */
  const ETAPES = ['Présences', 'Feuille de garde', 'Impression et enregistrement'];
  function rendre() {
    const g = garde(), ecartJ = numJour(etat.date) - numJour(aujourdhui());
    $('tete').innerHTML = `<a class="logo">Feuille de garde <small>maquette 2</small></a>
      <label>Section <select data-chg="section">${[1, 2, 3, 4].map(s => `<option ${s === etat.section ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <span class="date"><button data-act="prec" title="Garde précédente">◀</button><strong>${esc(dateLongue(etat.date))}</strong><button data-act="suiv" title="Garde suivante">▶</button>
      <small>${ecartJ === 0 ? "aujourd'hui" : ecartJ > 0 ? 'dans ' + ecartJ + ' j' : 'il y a ' + (-ecartJ) + ' j'}${g.enregistree ? ' · enregistrée' : ''}</small></span>
      <span class="pousse"></span><button data-act="agents" title="Paramétrage : liste des agents">⚙ Agents</button>`;
    $('etapes').innerHTML = ETAPES.map((t, i) => `<button data-act="etape" data-n="${i + 1}" class="${etat.etape === i + 1 ? 'actif' : ''}">${t}</button>`).join('');
    $('contenu').innerHTML = etat.etape === 1 ? etape1() : etat.etape === 2 ? etape2() : etape3();
    $('pied').innerHTML = (etat.etape > 1 ? `<button data-act="etape" data-n="${etat.etape - 1}">◀ ${ETAPES[etat.etape - 2]}</button>` : '<span></span>') + (etat.etape < 3 ? `<button class="pr" data-act="etape" data-n="${etat.etape + 1}">${ETAPES[etat.etape]} ▶</button>` : '<span></span>');
    document.body.className = 'etape' + etat.etape;
  }

  /* ---------- actions ---------- */
  const actions = {
    prec: () => { etat.date = plus(etat.date, -4); sauver(); },
    suiv: () => { etat.date = plus(etat.date, 4); sauver(); },
    suivante: () => { etat.date = plus(etat.date, 4); etat.etape = 1; sauver(); },
    section: (d, el) => { etat.section = +el.value; etat.date = prochaineGarde(etat.section); sauver(); },
    etape: d => { etat.etape = +d.n; sauver(); window.scrollTo(0, 0); },
    per: d => { per = d.per; rendre(); },
    pres: (d, el) => { garde().pres[d.id] = el.value; nettoyer(); sauver(); },
    'extra-ajout': d => { const g = garde(), a = agent(d.id); g.extras.push(a.id); g.pres[a.id] = a.statut === 'SPP' && a.regime === '24H' ? 'Garde 24 h' : 'Garde jour'; sauver(); const i = $('rech-' + a.statut); if (i) i.focus(); },
    'extra-creer': d => { const id = 'n' + (etat.seq++); etat.agents.push({ id, nom: d.nom, grade: d.type === 'SPP' ? 'SGT' : 'SAP', statut: d.type, section: null, regime: d.type === 'SPP' ? '24H' : '12H', comp: [], h0: { per: 0, san: 0 } }); actions['extra-ajout']({ id }); },
    'extra-suppr': d => { const g = garde(); g.extras = g.extras.filter(x => x !== d.id); delete g.pres[d.id]; nettoyer(); sauver(); },
    retirer: d => { delete garde().aff[per][d.slot]; sauver(); },
    vider: () => { if (confirm('Retirer tous les agents de la feuille de ' + (per === 'J' ? 'jour' : 'nuit') + ' ?')) { garde().aff[per] = {}; sauver(); } },
    copier: () => { const g = garde(); for (const s in g.aff.J) { const a = agent(g.aff.J[s]); if (a && present(a, 'N') && !g.aff.N[s] && !posteDe(a.id, 'N')) g.aff.N[s] = a.id; } for (const c in g.libre.J) if (!g.libre.N[c]) g.libre.N[c] = g.libre.J[c]; sauver(); },
    libre: (d, el) => { const g = garde(); g.libre[per][d.cell] = el.value; sauver(false); if (d.cell === 'D4') { const x = document.querySelector('.centre [data-auto="G26"]'); if (x) x.textContent = el.value; } },
    imprimer: () => { $('impression').innerHTML = `<div class="page">${feuilleHTML('J', false)}</div><div class="page">${feuilleHTML('N', false)}</div>`; window.print(); },
    enregistrer: () => { const g = garde(); g.enregistree = true; g.le = new Date().toISOString(); sauver(); },
    agents: () => { filtre = ''; $('ag-filtre').value = ''; rendreAgents(); $('dlg-agents').showModal(); },
    'ag-fermer': () => $('dlg-agents').close(),
    'ag-ajout': () => { etat.agents.unshift({ id: 'n' + (etat.seq++), nom: '', grade: 'SAP', statut: 'SPV', section: null, regime: '12H', comp: [], h0: { per: 0, san: 0 } }); filtre = ''; $('ag-filtre').value = ''; sauver(false); rendreAgents(); $('dlg-agents').querySelector('.defile').scrollTop = 0; $('ag-corps').querySelector('input.nom').focus(); },
    'ag-suppr': d => { const a = agent(d.id); if (confirm('Supprimer ' + (nomAff(a) || 'cet agent') + ' de la base ?')) { etat.agents = etat.agents.filter(x => x.id !== d.id); sauver(false); rendreAgents(); } },
    ag: (d, el) => {
      const a = agent(d.id), v = el.value;
      if (d.champ === 'nom') a.nom = v.toUpperCase().trim(); else if (d.champ === 'section') a.section = v === '—' ? null : +v; else a[d.champ] = v;
      if (d.champ === 'statut') { if (v === 'SPV') { a.section = null; a.regime = '12H'; } else a.regime = '24H'; }
      sauver(false); if (d.champ === 'statut') rendreAgents();
    },
    'ag-comp': (d, el) => { const a = agent(d.id), s = new Set(a.comp); el.checked ? s.add(d.comp) : s.delete(d.comp); a.comp = Object.keys(COMP).filter(k => s.has(k)); sauver(false); },
    reinit: () => { if (confirm('Effacer toutes les données de la maquette (agents, gardes, historique) ?')) { etat = initial(); $('dlg-agents').close(); sauver(); } },
  };
  document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && actions[el.dataset.act]) actions[el.dataset.act](el.dataset, el); });
  document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && actions[el.dataset.chg]) actions[el.dataset.chg](el.dataset, el); });
  document.addEventListener('input', e => { const el = e.target; if (el.dataset.rech) suggestions(el.dataset.rech, el.value); else if (el.id === 'ag-filtre') { filtre = el.value; rendreAgents(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.rech) { const b = $('sugg-' + e.target.dataset.rech).querySelector('button'); if (b) b.click(); } });
  $('dlg-agents').addEventListener('close', () => { nettoyer(); sauver(); });

  /* ---------- glisser-déposer ---------- */
  let traine = null; // { id, de } : agent déplacé et, s'il vient de la feuille, sa case d'origine
  const fin = () => { traine = null; document.body.classList.remove('glisse'); document.querySelectorAll('.oui,.non,.survol,.cible').forEach(x => x.classList.remove('oui', 'non', 'survol', 'cible')); };
  document.addEventListener('dragstart', e => {
    const el = e.target.closest && e.target.closest('[data-agent]'); if (!el) return;
    traine = { id: el.dataset.agent, de: el.dataset.de || null }; e.dataTransfer.setData('text/plain', traine.id); e.dataTransfer.effectAllowed = 'move';
    const a = agent(traine.id);
    document.querySelectorAll('#atelier [data-slot]').forEach(td => td.classList.add(a.comp.includes(POSTES[td.dataset.slot].comp) ? 'oui' : 'non'));
    document.body.classList.add('glisse');
  });
  document.addEventListener('dragend', fin);
  document.addEventListener('dragover', e => {
    if (!traine) return;
    const td = e.target.closest('td.oui'), zone = e.target.closest('[data-zone]');
    document.querySelectorAll('.survol').forEach(x => x.classList.remove('survol'));
    document.querySelectorAll('[data-zone]').forEach(z => z.classList.toggle('cible', !!traine.de && z === zone));
    if (td) { td.classList.add('survol'); e.preventDefault(); } else if (zone && traine.de) e.preventDefault();
  });
  document.addEventListener('drop', e => {
    if (!traine) return; e.preventDefault();
    const td = e.target.closest('td.oui'), t = traine, g = garde(); fin();
    if (td) {
      const slot = td.dataset.slot, occupant = g.aff[per][slot];
      affecter(per, slot, t.id);
      if (occupant && occupant !== t.id && t.de && agent(occupant).comp.includes(POSTES[t.de].comp)) g.aff[per][t.de] = occupant; // échange de deux cases
      sauver();
    } else if (e.target.closest('[data-zone]') && t.de) { delete g.aff[per][t.de]; sauver(); }
  });

  window.addEventListener('storage', e => { if (e.key === CLE) { etat = lire() || etat; rendre(); } });
  rendre();
})();
