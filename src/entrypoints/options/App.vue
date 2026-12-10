<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { browser } from "wxt/browser";
import { cleanLines, compilePatterns } from "@/lib/patterns";
import {
  DEFAULT_CONFIG,
  getApiError,
  getConfig,
  getToken,
  setApiError,
  setConfig,
  setToken,
} from "@/lib/storage";
import type { Action, ApiError, Message, TokenCheck } from "@/lib/types";

const enabled = ref(DEFAULT_CONFIG.enabled);
const action = ref<Action>(DEFAULT_CONFIG.action);
const patternsText = ref("");
const token = ref("");
const hasToken = ref(false);
const probe = ref("src/features/proxies/__integration__/ProxyCreate.test.ts");
const check = ref<TokenCheck | null>(null);
const checking = ref(false);
const apiError = ref<ApiError | null>(null);
const saved = ref(false);

const matcher = computed(() => compilePatterns(cleanLines(patternsText.value)));
const probeHit = computed(() => {
  const path = probe.value.trim();
  return path ? matcher.value.match(path) : null;
});

onMounted(async () => {
  const config = await getConfig();
  enabled.value = config.enabled;
  action.value = config.action;
  patternsText.value = config.patterns.join("\n");
  hasToken.value = !!(await getToken());
  apiError.value = await getApiError();
});

async function save() {
  await setConfig({
    enabled: enabled.value,
    action: action.value,
    patterns: cleanLines(patternsText.value),
  });
  // An empty field keeps the stored token: it is never shown back.
  if (token.value.trim()) {
    await setToken(token.value);
    hasToken.value = true;
    token.value = "";
  }
  saved.value = true;
  setTimeout(() => (saved.value = false), 1600);
}

async function testToken() {
  checking.value = true;
  check.value = null;
  const candidate = token.value.trim() || (await getToken());
  check.value = await browser.runtime.sendMessage({
    type: "testToken",
    token: candidate,
  } satisfies Message);
  checking.value = false;
}

async function forgetToken() {
  await setToken("");
  await setApiError(null);
  hasToken.value = false;
  token.value = "";
  check.value = null;
  apiError.value = null;
}

const when = (t: number) =>
  new Date(t).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
</script>

<template>
  <main class="sheet">
    <h1>Blinders</h1>
    <p class="intro">
      Les fichiers qui correspondent à ces motifs sont repliés, ou marqués « Viewed », dès
      que tu ouvres la PR. Si tu en rouvres un, il le reste : Blinders n'y revient pas.
    </p>

    <div class="field">
      <label class="check">
        <input v-model="enabled" type="checkbox" />
        <span>Actif</span>
      </label>
    </div>

    <div class="field">
      <span class="head">Que faire de ces fichiers</span>
      <label class="check">
        <input v-model="action" type="radio" value="collapse" />
        <span>
          Les replier
          <span class="sub">Dans la page seulement : rien n'est enregistré chez GitHub.</span>
        </span>
      </label>
      <label class="check">
        <input v-model="action" type="radio" value="viewed" />
        <span>
          Les marquer comme « Viewed »
          <span class="sub">GitHub les replie aussi, et s'en souvient d'une visite à l'autre.</span>
        </span>
      </label>
    </div>

    <div class="field">
      <label class="head" for="patterns">Fichiers à masquer</label>
      <p class="hint">
        Un motif par ligne, sur le chemin depuis la racine du repo. Un glob par défaut
        (<code>**/__integration__/**</code>), une regex si la ligne s'écrit
        <code>/…/</code>. Les lignes qui commencent par <code>#</code> sont ignorées.
      </p>
      <textarea id="patterns" v-model="patternsText" rows="6" spellcheck="false" />
      <ul v-if="matcher.errors.length" class="errors">
        <li v-for="e in matcher.errors" :key="e.line">
          <code>{{ e.line }}</code> : {{ e.message }}
        </li>
      </ul>
    </div>

    <div class="field">
      <label class="head" for="probe">Essayer un chemin</label>
      <input id="probe" v-model="probe" type="text" spellcheck="false" />
      <p class="verdict" :class="{ hit: probeHit }">
        <template v-if="!probe.trim()">&nbsp;</template>
        <template v-else-if="probeHit">Masqué par <code>{{ probeHit }}</code></template>
        <template v-else>Visible</template>
      </p>
    </div>

    <hr />

    <div class="field">
      <label class="head" for="token">Token GitHub (facultatif)</label>
      <p class="hint">
        Sert seulement à marquer en « Viewed ». Avec un token, Blinders marque les fichiers par l'API, avant même que la page les
        affiche, y compris dans les très grosses PR. Sans token, il coche les cases dans la
        page. Token classique : scope <code>repo</code>. Fine-grained : « Pull requests » en
        lecture et écriture sur les repos voulus. Si l'organisation impose le SSO, autorise
        le token pour elle. Il reste dans ce navigateur et ne part que vers api.github.com.
      </p>
      <input
        id="token"
        v-model="token"
        type="password"
        autocomplete="off"
        spellcheck="false"
        :placeholder="hasToken ? 'token enregistré, laisser vide pour le garder' : 'ghp_… ou github_pat_…'"
      />
      <div class="token-row">
        <button type="button" class="quiet" :disabled="checking || (!token && !hasToken)" @click="testToken">
          Tester
        </button>
        <button v-if="hasToken" type="button" class="quiet" @click="forgetToken">Oublier le token</button>
        <span v-if="check?.ok" class="ok">Connecté en tant que {{ check.login }}</span>
        <span v-else-if="check" class="ko">{{ check.error }}</span>
      </div>
      <p v-if="apiError" class="ko last">
        Dernier échec de l'API, le {{ when(apiError.t) }} ({{ apiError.message }}). La page a
        pris le relais.
      </p>
    </div>

    <div class="save-row">
      <button type="button" class="primary" :disabled="matcher.errors.length > 0" @click="save">
        Enregistrer
      </button>
      <span class="saved" :class="{ on: saved }">Enregistré</span>
    </div>
  </main>
</template>

<style scoped>
.sheet {
  max-width: 620px;
  margin: 28px auto 40px;
  padding: 24px 34px 26px;
}

/* Dans la modale d'options de Chrome, la feuille occupe tout. */
@media (max-width: 700px) {
  .sheet {
    margin: 0 auto;
    min-height: 100vh;
    border: 0;
    border-radius: 0;
  }
}

h1 {
  font-family: var(--serif);
  font-size: 28px;
  font-weight: 400;
  margin: 0;
}

.intro {
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--ink-2);
  margin: 8px 0 28px;
}

.field {
  margin: 0 0 22px;
}

.head {
  display: block;
  font-family: var(--mono);
  font-size: 10.5px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--ink-3);
  margin-bottom: 4px;
}

.hint {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--ink-3);
  margin: 0 0 8px;
}

code {
  font-family: var(--mono);
  font-size: 0.92em;
}

textarea,
input[type="text"],
input[type="password"] {
  width: 100%;
  font-family: var(--mono);
  font-size: 13px;
  color: var(--ink);
  background: transparent;
  border: 1px solid var(--rule);
  border-radius: 2px;
  padding: 9px 10px;
  resize: vertical;
}

textarea:focus,
input[type="text"]:focus,
input[type="password"]:focus {
  outline: none;
  border-color: var(--iris);
}

.check {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 13.5px;
  color: var(--ink-2);
  cursor: pointer;
}

.check input {
  margin-top: 2px;
  accent-color: var(--iris);
}

.check + .check {
  margin-top: 10px;
}

.check .sub {
  display: block;
  font-size: 12.5px;
  color: var(--ink-3);
}

.errors {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  font-size: 12.5px;
  color: var(--sand);
}

.verdict {
  margin: 6px 0 0;
  font-size: 12.5px;
  color: var(--ink-3);
}

.verdict.hit {
  color: var(--iris);
}

.token-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;
}

.quiet {
  padding: 8px 12px;
  font-size: 13px;
  border: 1px solid var(--rule);
  background: transparent;
  color: var(--ink-2);
}

.quiet:hover:not(:disabled) {
  border-color: var(--ink);
  color: var(--ink);
}

button:disabled {
  opacity: 0.5;
  cursor: default;
}

.ok,
.ko {
  font-size: 12.5px;
}

.ok {
  color: var(--iris);
}

.ko {
  color: var(--sand);
}

.last {
  margin: 10px 0 0;
}

hr {
  border: 0;
  border-top: 1px solid var(--rule);
  margin: 30px 0 24px;
}

.save-row {
  display: flex;
  align-items: center;
  gap: 14px;
}

.primary {
  border: 1px solid var(--iris);
  background: var(--iris);
  color: var(--chalk);
}

.saved {
  font-family: var(--mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--ink-3);
  opacity: 0;
  transition: opacity 0.2s ease;
}

.saved.on {
  opacity: 1;
}
</style>
