/* 404 page. */
import { wordmark } from "../../ui/components.js";

export function notFound() {
  return `<main style="min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px">${wordmark()}<p class="mono subtle" style="margin-top:40px;font-size:12px">404</p><h1 style="margin-top:8px;font-size:28px;font-weight:600">Uncharted territory.</h1><p class="muted" style="margin-top:8px">This page doesn't exist.</p><div style="margin-top:32px;display:flex;gap:12px"><a class="btn btn-secondary" href="#/">Home</a><a class="btn btn-primary" href="#/app/map">Market Map</a></div></main>`;
}

