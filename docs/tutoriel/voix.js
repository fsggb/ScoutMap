// Synthese vocale pour les tutoriels video (XTTS-v2, voix « Damien Black »), avec un cache sur
// disque (un meme texte n'est synthetise qu'une fois) et un SEUL chargement du modele pour toute
// la video : un processus Python persistant (serveur_xtts.py) recoit chaque phrase sur son
// entree standard et renvoie le fichier + sa duree. Recharger le modele a chaque phrase serait
// beaucoup trop lent (plusieurs secondes par phrase rien que pour le chargement).
//
// Installation (une fois par environnement) : voir fsggb/outils-ia-cloud, synthese-vocale/README.md
// (XTTS-v2 est sous licence CPML, usage non commercial uniquement ; necessite une confirmation
// explicite de l'utilisateur avant d'etre installe, deja obtenue pour cette federation).
'use strict';
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const { createHash } = require('node:crypto');
const { existsSync, mkdirSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const DOSSIER_CACHE = path.join(__dirname, '..', '..', 'assets', '.tmp-voix');
const PYTHON = process.env.XTTS_PYTHON || '/tmp/claude-0/xtts/xtts-venv/bin/python3';
const SERVEUR = process.env.XTTS_SERVEUR || '/home/user/outils-ia-cloud/synthese-vocale/serveur_xtts.py';

let proc = null;
function serveur() {
  if (proc) return proc;
  proc = spawn(PYTHON, [SERVEUR], { cwd: path.dirname(SERVEUR), stdio: ['pipe', 'pipe', 'inherit'] });
  proc.file = [];
  createInterface({ input: proc.stdout }).on('line', (ligne) => { const suite = proc.file.shift(); if (suite) suite(JSON.parse(ligne)); });
  proc.on('exit', (code) => { if (code) console.log('  (serveur de voix arrete, code ' + code + ')'); });
  return proc;
}

function demander(texte, sortie) {
  const p = serveur();
  return new Promise((resolve, reject) => {
    p.file.push((rep) => (rep.ok ? resolve(rep) : reject(new Error(rep.erreur))));
    p.stdin.write(JSON.stringify({ texte, sortie }) + '\n');
  });
}

async function synthese(texte) {
  mkdirSync(DOSSIER_CACHE, { recursive: true });
  const fichier = path.join(DOSSIER_CACHE, createHash('sha1').update(texte).digest('hex').slice(0, 16) + '.wav');
  if (!existsSync(fichier)) await demander(texte, fichier);
  const duree = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', fichier]).toString());
  return { fichier, duree };
}

function arreter() { if (proc) { proc.stdin.end(); proc = null; } }

module.exports = { synthese, arreter };
