// Copyright (c) 2026 kldhsh123. Licencia Apache-2.0 (ver LICENSE).
export class MapGenerationError extends Error {
  constructor(message, context = {}) {
    super(message);
    this.name = 'MapGenerationError';
    this.context = context;
  }
}
