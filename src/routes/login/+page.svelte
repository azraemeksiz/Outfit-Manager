<script lang="ts">
  import Icon from '$lib/Icon.svelte';
  import { supabase } from '$lib/supabase'

  let email = ''
  let password = ''
  let errorMsg = ''
  let loading = false

  async function handleLogin() {
    loading = true
    errorMsg = ''
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      errorMsg = error.message
    } else {
      window.location.href = '/'
    }
    loading = false
  }
</script>

<div class="flex flex-col items-center justify-center min-h-screen font-sans" style="background: #ffffff">
  <div class="w-full max-w-sm px-6">

    <div class="text-center mb-10">
      <div class="flex justify-center mb-4" style="color: var(--accent);"><Icon name="hanger" size={48} /></div>
      <h1 class="text-3xl font-semibold text-gray-900 tracking-tight">Outfit Manager</h1>
      <p class="text-gray-400 mt-1 text-sm">Your smart outfit planner</p>
    </div>

    <div class="bg-white rounded-lg p-8 border border-pink-100">

      <input
        type="email"
        placeholder="Email"
        bind:value={email}
        class="w-full bg-gray-50 rounded-lg px-4 py-3.5 mb-3 font-medium text-gray-800 placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-pink-300 border-none"
      />

      <input
        type="password"
        placeholder="Password"
        bind:value={password}
        class="w-full bg-gray-50 rounded-lg px-4 py-3.5 mb-4 font-medium text-gray-800 placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-pink-300 border-none"
      />

      {#if errorMsg}
        <p class="text-red-400 text-sm mb-4 font-medium">{errorMsg}</p>
      {/if}

      <button
        onclick={handleLogin}
        disabled={loading}
        class="w-full py-4 rounded-lg font-medium text-white text-base transition-all active:scale-95 disabled:opacity-50"
        style="background: var(--accent);"
      >
        {loading ? 'Logging in...' : 'Login'}
      </button>

      <div class="text-center mt-5 space-y-2">
        <p class="text-sm text-gray-400">
          No account? <a href="/register" class="text-pink-500 font-semibold hover:underline">Register</a>
        </p>
        <p class="text-sm">
          <a href="/forgot-password" class="text-pink-400 text-xs hover:underline">Forgot password?</a>
        </p>
      </div>
    </div>
  </div>
</div>
