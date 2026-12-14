<script lang="ts">
  /**
   * The link in the password reset email opens this page. Supabase signs the user in from the link
   * (the code in the address), then the user sets a new password.
   */
  import { onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import { supabase } from '$lib/supabase'

  let password = ''
  let confirm = ''
  let errorMsg = ''
  let successMsg = ''
  let loading = false
  let ready = false
  let linkProblem = false

  onMount(async () => {
    const code = new URL(window.location.href).searchParams.get('code')
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) {
        // the session may already have been set from the link by the client itself
        const { data } = await supabase.auth.getSession()
        if (!data.session) linkProblem = true
      }
    } else {
      const { data } = await supabase.auth.getSession()
      if (!data.session) linkProblem = true
    }
    ready = true
  })

  async function save() {
    errorMsg = ''
    if (password.length < 6) {
      errorMsg = 'The password needs at least 6 characters.'
      return
    }
    if (password !== confirm) {
      errorMsg = 'The two passwords are not the same.'
      return
    }
    loading = true
    const { error } = await supabase.auth.updateUser({ password })
    loading = false
    if (error) {
      errorMsg = error.message
      return
    }
    successMsg = 'Your password is changed.'
    setTimeout(() => goto('/'), 1500)
  }
</script>

<div class="flex flex-col items-center justify-center min-h-screen bg-gray-100">
  <div class="bg-white p-8 rounded-xl shadow-md w-full max-w-sm">
    <h1 class="text-2xl font-bold mb-2 text-center">New Password</h1>

    {#if !ready}
      <p class="text-gray-500 text-sm text-center">Checking the link...</p>
    {:else if linkProblem}
      <p class="text-gray-600 text-sm text-center mb-4">
        This link does not work (any more). Open it in the same browser where you asked for it, or ask for a new link.
      </p>
      <a href="/forgot-password" class="block text-center text-blue-600 hover:underline text-sm">Send a new link</a>
    {:else}
      <p class="text-gray-500 text-sm text-center mb-6">Choose a new password for your account.</p>
      <input
        type="password"
        placeholder="New password"
        bind:value={password}
        class="w-full border rounded-lg px-4 py-2 mb-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <input
        type="password"
        placeholder="New password again"
        bind:value={confirm}
        class="w-full border rounded-lg px-4 py-2 mb-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {#if errorMsg}<p class="text-red-500 text-sm mb-3">{errorMsg}</p>{/if}
      {#if successMsg}<p class="text-green-600 text-sm mb-3">{successMsg}</p>{/if}
      <button
        on:click={save}
        disabled={loading}
        class="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
      >
        {loading ? 'Saving...' : 'Save new password'}
      </button>
    {/if}
  </div>
</div>
