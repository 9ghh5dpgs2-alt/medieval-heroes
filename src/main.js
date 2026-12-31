import { MedievalHeroesApp } from './ui/app.js';

const root = document.getElementById('app');
if (root) {
  window.__medievalHeroesApp = new MedievalHeroesApp(root);
}
