import { end, metres } from './route.js';
import './menu.css';

const photos = import.meta.glob('./garage/*.webp', { eager: true, query: '?url', import: 'default' });
export const imageFor = (id) => photos['./garage/' + id + '.webp'];

export function logbook() {
  const garage = document.getElementById('garage');
  garage.classList.add('blackwater');
  const routes = garage.querySelector('.tracks');
  routes.setAttribute('aria-label', 'Blackwater Track');
  routes.innerHTML = `
    <h3>Tasmania &nbsp;/&nbsp; West Coast <span>${metres(end)} m</span></h3>
    <h2>Blackwater Track</h2>
    <ol>
      <li><em>01</em>Blackwater to the creek<span>374 m</span></li>
      <li><em>02</em>Spillway to Windthrow<span>456 m</span></li>
      <li><em>03</em>Corkscrew to the coast<span>370 m</span></li>
    </ol>
    <p><i aria-hidden="true"></i>Eight bog holes. Park at the lighthouse.</p>`;
}
