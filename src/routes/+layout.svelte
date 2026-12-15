<script lang="ts">
  import './layout.css';
  import favicon from '$lib/assets/favicon.svg';
  import { page } from '$app/stores';
  import Icon from '$lib/Icon.svelte';

  let { children } = $props();

  // Five tabs (2026-12-15); Settings is on the home page, Laundry on the home page and in the closet.
  const navItems = [
    { href: '/', label: 'Home', icon: 'home' },
    { href: '/wardrobe', label: 'Closet', icon: 'closet' },
    { href: '/suggest', label: 'Suggest', icon: 'suggest' },
    { href: '/outfits', label: 'Outfits', icon: 'outfits' },
    { href: '/calendar', label: 'Plan', icon: 'plan' }
  ] as const;

  const hideNavRoutes = ['/login', '/register', '/forgot-password', '/reset-password'];

  function isActive(href: string): boolean {
    return $page.url.pathname === href;
  }

  const showNav = $derived(!hideNavRoutes.includes($page.url.pathname));
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
  <title>Outfit Manager</title>
  <meta name="description" content="Smart outfit suggestions based on weather, color theory, and your personal style." />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#ffffff" />
</svelte:head>

{@render children()}

{#if showNav}
<nav class="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 z-50 font-sans" style="padding-bottom: env(safe-area-inset-bottom)">
  <div class="flex justify-around items-center py-2 max-w-lg mx-auto">
    {#each navItems as item}
      <a href={item.href} class="flex flex-col items-center gap-0.5 px-3 py-1.5 transition-all {isActive(item.href) ? 'text-pink-600' : 'text-gray-400'}">
        <Icon name={item.icon} />
        <span class="text-[10px]">{item.label}</span>
      </a>
    {/each}
  </div>
</nav>
{/if}
