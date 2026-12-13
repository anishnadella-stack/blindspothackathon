import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';

// jsdom's Blob cannot be structured-cloned by fake-indexeddb; Node's Blob can (real browsers are fine).
(globalThis as { Blob: unknown }).Blob = NodeBlob;
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
