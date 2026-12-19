import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	// Prepared when the dev server starts. Found only later, it made Vite reload the open add form and the chosen photo was lost.
	optimizeDeps: { include: ['@huggingface/transformers'] },
	// The type model runs in a worker that loads its parts separately.
	worker: { format: 'es' },
	// Svelte components must load their browser build when tests mount them.
	resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
	test: { include: ['src/**/*.test.ts'] }
});
