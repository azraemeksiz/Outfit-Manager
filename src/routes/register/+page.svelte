<script lang="ts">
  import Icon from '$lib/Icon.svelte';
  import { supabase } from '$lib/supabase'
  import { goto } from '$app/navigation'

  let email = ''
  let password = ''
  let confirmPassword = ''
  let errorMsg = ''
  let successMsg = ''
  let loading = false

  async function handleRegister() {
    loading = true
    errorMsg = ''
    successMsg = ''
    if (password !== confirmPassword) {
      errorMsg = 'Passwords do not match.'
      loading = false
      return
    }
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) {
      errorMsg = error.message
    } else if (data.session) {
      // email confirmation is off in Supabase: the new user is already signed in
      goto('/')
      return
    } else {
      successMsg = 'Account created! Please check your email to confirm.'
    }
    loading = false
  }
</script>

<div class="flex flex-col items-center justify-center min-h-screen font-sans" style="background: #ffffff">
  <div class="w-full max-w-sm px-6">

    <div class="text-center mb-10">
      <div class="flex justify-center mb-4" style="color: var(--accent);"><Icon name="hanger" size={48} /></div>
      <h1 class="text-3xl font-semibold text-gray-900 tracking-tight">Create Account</h1>
      <p class="text-gray-400 mt-1 text-sm">Start planning your outfits</p>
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
        class="w-full bg-gray-50 rounded-lg px-4 py-3.5 mb-3 font-medium text-gray-800 placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-pink-300 border-none"
      />

      <input
        type="password"
        placeholder="Confirm Password"
        bind:value={confirmPassword}
        class="w-full bg-gray-50 rounded-lg px-4 py-3.5 mb-4 font-medium text-gray-800 placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-pink-300 border-none"
      />

      {#if errorMsg}
        <p class="text-red-400 text-sm mb-4 font-medium">{errorMsg}</p>
      {/if}
      {#if successMsg}
        <p class="text-pink-500 text-sm mb-4 font-medium">{successMsg}</p>
      {/if}

      <button
        onclick={handleRegister}
        disabled={loading}
        class="w-full py-4 rounded-lg font-medium text-white text-base transition-all active:scale-95 disabled:opacity-50"
        style="background: var(--accent);"
      >
        {loading ? 'Creating account...' : 'Register'}
      </button>

      <p class="text-center text-sm mt-5 text-gray-400">
        Already have an account? <a href="/login" class="text-pink-500 font-semibold hover:underline">Login</a>
      </p>
    </div>
  </div>
</div>
