const COURSES = [
  { name: "CAAM part 145", aliases: ["CAAM part 145", "CAAM CAR 145", "CAAM 145"] },
  { name: "Singapore Aviation Regulation part 145", aliases: ["Singapore Aviation Regulation part 145", "SAR 145", "Singapore CAR 145", "Singapore part 145", "Singapore aviation regulations part 145"] },
  { name: "EASA part 145", aliases: ["EASA part 145", "EASA 145", "EU part 145"] },
  { name: "FAA part 39, 43 and 145", aliases: ["FAA part 39 43 and 145", "FAA parts 39 43 145", "FAR 39 43 145", "14 CFR 39 43 145"] },
  { name: "DGCA India part 145", aliases: ["DGCA India part 145", "DGCA CAR 145", "India part 145", "DGCA 145"] },
  { name: "CAAT TCAR 8 P-145", aliases: ["CAAT TCAR 8 P 145", "TCAR 8 P 145", "CAAT part 145", "TCAR P 145"] },
  { name: "CAAM Air legislation Module 10", aliases: ["CAAM Air legislation Module 10", "Air law Module 10", "Aviation legislation Module 10", "CAAM Module 10"] },
  { name: "BMM Company Procedure", aliases: ["BMM Company Procedure", "BMM Company Procedures", "BMM Procedure"] },
  { name: "FAA Repair Station and Quality Control Manual", aliases: ["FAA Repair Station and Quality Control Manual", "FAA Repair Station Quality Control Manual", "FAA RSM QC Manual", "Repair Station and Quality Control Manual"] },
  { name: "Human Factor Module 9", aliases: ["Human Factor Module 9", "Human Factors Module 9", "HF Module 9", "Human Factor Module Nine"] },
  { name: "EWIS", aliases: ["EWIS", "Electrical Wiring Interconnection System", "Electrical Wiring Interconnection Systems"] },
  { name: "Fuel Tank Safety", aliases: ["Fuel Tank Safety", "Fuel Tank Safety Training", "FTS"] },
  { name: "EASA part IS", aliases: ["EASA part IS", "EASA part I S", "EASA Part-IS", "EASA IS"] },
  { name: "A320 general familiarisation", aliases: ["A320 general familiarisation", "A320 general familiarization", "A320 familiarisation", "A320 familiarization"] },
  { name: "A350 general familiarisation", aliases: ["A350 general familiarisation", "A350 general familiarization", "A350 familiarisation", "A350 familiarization"] },
  { name: "B777 general familiarisation", aliases: ["B777 general familiarisation", "B777 general familiarization", "B777 familiarisation", "B777 familiarization"] },
  { name: "Electro Static Discharge Sensitive", aliases: ["Electro Static Discharge Sensitive", "Electrostatic Discharge Sensitive", "ESD Sensitive", "ESDS", "Electro Static Discharge"] },
  { name: "Critical Maintenance Task", aliases: ["Critical Maintenance Task", "Critical Maintenance Tasks", "Critical Task", "CMT"] },
  { name: "Suspected Unapprove Parts", aliases: ["Suspected Unapprove Parts", "Suspected Unapproved Parts", "Suspected Unapproved Part", "SUP"] },
  { name: "ATA 300", aliases: ["ATA 300", "ATA Specification 300", "ATA Spec 300"] },
  { name: "Calibration", aliases: ["Calibration", "Calibration Training", "Calibrations"] },
  { name: "Safety Awareness", aliases: ["Safety Awareness", "Aviation Safety Awareness", "Safety Awareness Training"] },
];

const state = { user: null, records: [], page: "overview", currentRecord: null, editing: false, editBaseline: null, files: [], register: false, toastTimer: null };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const screens = { welcome: $("#welcome-screen"), auth: $("#auth-screen"), workspace: $("#workspace-screen") };
let supabaseClient = null;

function showScreen(name) {
  Object.entries(screens).forEach(([key, element]) => element.classList.toggle("hidden", key !== name));
}

function getSupabase() {
  if (supabaseClient) return supabaseClient;
  const config = window.MERIDIAN_CONFIG || {};
  if (!config.url || !config.publishableKey) throw new Error("Supabase is not connected yet. Add the project URL and publishable key to the GitHub repository variables, then redeploy.");
  if (!window.supabase?.createClient) throw new Error("The Supabase client could not load. Check the internet connection and reload the page.");
  supabaseClient = window.supabase.createClient(config.url, config.publishableKey, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true } });
  return supabaseClient;
}

async function api(path, options = {}) {
  const client = getSupabase();
  const method = options.method || "GET";
  if (path === "/api/session") {
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData.session) return { user: null };
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    return { user: data.user ? { id: data.user.id, email: data.user.email, name: data.user.user_metadata?.full_name || data.user.email } : null };
  }
  if (path === "/api/register") {
    const input = JSON.parse(options.body || "{}");
    const { data, error } = await client.auth.signUp({ email: input.email, password: input.password, options: { data: { full_name: input.name, team_invite_code: input.inviteCode }, emailRedirectTo: window.location.href.split("#")[0] } });
    if (error) {
      if (/database error saving new user/i.test(error.message)) throw new Error("The invite code was not accepted or all four seats are in use. Check the code with your workspace owner.");
      throw error;
    }
    return data.session ? { user: { id: data.user.id, email: data.user.email, name: data.user.user_metadata?.full_name || data.user.email } } : { user: null, needsEmailVerification: true };
  }
  if (path === "/api/login") {
    const input = JSON.parse(options.body || "{}");
    const { data, error } = await client.auth.signInWithPassword({ email: input.email, password: input.password });
    if (error) throw error;
    return { user: { id: data.user.id, email: data.user.email, name: data.user.user_metadata?.full_name || data.user.email } };
  }
  if (path === "/api/logout") {
    const { error } = await client.auth.signOut(); if (error) throw error; return { ok: true };
  }
  if (path === "/api/records" && method === "GET") {
    const { data, error } = await client.from("training_records").select("id,title,source_files,rows,warnings,created_at").order("created_at", { ascending: false });
    if (error) throw error;
    return { records: data.map(fromDatabaseRecord) };
  }
  if (path === "/api/records" && method === "POST") {
    const input = JSON.parse(options.body || "{}");
    const { data, error } = await client.from("training_records").insert({ user_id: state.user.id, title: input.title, source_files: input.sourceFiles, rows: input.rows, warnings: input.warnings }).select("id,title,source_files,rows,warnings,created_at").single();
    if (error) throw error;
    return { record: fromDatabaseRecord(data) };
  }
  const match = path.match(/^\/api\/records\/([^/]+)$/);
  if (match && method === "PUT") {
    const input = JSON.parse(options.body || "{}");
    const { data, error } = await client.from("training_records").update({ title: input.title, rows: input.rows, warnings: input.warnings }).eq("id", decodeURIComponent(match[1])).eq("user_id", state.user.id).select("id,title,source_files,rows,warnings,created_at").single();
    if (error) throw error;
    return { record: fromDatabaseRecord(data) };
  }
  if (match && method === "DELETE") {
    const { error } = await client.from("training_records").delete().eq("id", decodeURIComponent(match[1])).eq("user_id", state.user.id);
    if (error) throw error; return { ok: true };
  }
  throw new Error("That Supabase operation is not available.");
}

function fromDatabaseRecord(record) {
  return { id: record.id, title: record.title, sourceFiles: record.source_files || [], rows: record.rows || [], warnings: record.warnings || [], createdAt: record.created_at };
}

function setAuthMode(register) {
  state.register = register;
  $("#auth-title").textContent = register ? "Make it yours." : "Welcome back.";
  $("#auth-subtitle").textContent = register ? "Create one of the four private seats for your team." : "Sign in to pick up where your records left off.";
  $("#name-field").classList.toggle("hidden", !register);
  $("#invite-field").classList.toggle("hidden", !register);
  $("#auth-name").required = register;
  $("#auth-invite").required = register;
  $("#auth-password").autocomplete = register ? "new-password" : "current-password";
  $("#password-hint").textContent = register ? "At least 12 characters. Choose a unique password." : "Use your team password.";
  $("#auth-submit").innerHTML = register ? 'Create private account <span aria-hidden="true">↗</span>' : 'Sign in <span aria-hidden="true">↗</span>';
  $("#auth-switch").innerHTML = register ? 'Already have an account? <button type="button" id="toggle-register">Sign in</button>' : 'Joining the team? <button type="button" id="toggle-register">Create an account</button>';
  $("#toggle-register").addEventListener("click", () => { setAuthMode(!state.register); $("#auth-error").classList.add("hidden"); });
}

function enterAuth() { setAuthMode(false); $("#auth-error").classList.add("hidden"); showScreen("auth"); }
$("#open-login").addEventListener("click", enterAuth);
$("#enter-workspace").addEventListener("click", enterAuth);
$("#back-to-welcome").addEventListener("click", () => showScreen("welcome"));
$("#auth-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("#auth-submit"); const error = $("#auth-error");
  button.disabled = true; button.textContent = state.register ? "Creating your account…" : "Signing in…"; error.classList.add("hidden");
  try {
    const payload = { email: $("#auth-email").value.trim(), password: $("#auth-password").value };
    const result = state.register
      ? await api("/api/register", { method: "POST", body: JSON.stringify({ ...payload, name: $("#auth-name").value.trim(), inviteCode: $("#auth-invite").value.trim() }) })
      : await api("/api/login", { method: "POST", body: JSON.stringify(payload) });
    if (result.needsEmailVerification) {
      error.textContent = "Your account has been created. Confirm the email from Supabase, then return here to sign in. Check with your workspace owner if the invite code or team seats need attention.";
      error.classList.remove("hidden");
      return;
    }
    state.user = result.user;
    await loadRecords();
    showWorkspace();
  } catch (err) {
    error.textContent = err.message.includes("Failed to fetch") ? "Could not reach Supabase. Check your internet connection and try again. If it continues, ask the workspace owner to check the Supabase project status." : err.message;
    error.classList.remove("hidden");
  } finally {
    button.disabled = false;
    button.innerHTML = state.register ? 'Create private account <span aria-hidden="true">↗</span>' : 'Sign in <span aria-hidden="true">↗</span>';
  }
});

async function loadRecords() { const result = await api("/api/records"); state.records = result.records || []; }

function showWorkspace() {
  showScreen("workspace");
  const name = state.user?.name || state.user?.email || "Team member";
  $("#user-name").textContent = name;
  $("#user-email").textContent = state.user?.email || "";
  $("#user-avatar").textContent = name.trim().charAt(0).toUpperCase() || "M";
  $("#today-label").textContent = new Intl.DateTimeFormat(undefined, { day: "2-digit", month: "short", year: "numeric" }).format(new Date()).toUpperCase();
  refreshOverview();
  showPage("overview");
}

$("#sign-out").addEventListener("click", async () => { try { await api("/api/logout", { method: "POST" }); } catch {} state.user = null; state.records = []; state.currentRecord = null; showScreen("welcome"); });

function showPage(page) {
  state.page = page;
  ["overview", "history", "upload", "table"].forEach(item => $(`#${item}-page`).classList.toggle("hidden", item !== page));
  $$(".side-link").forEach(link => link.classList.toggle("active", link.dataset.page === page));
  const titles = { overview: ["YOUR TRAINING OVERVIEW", "Good to see you."], history: ["YOUR PRIVATE LIBRARY", "Saved tables."], upload: ["ADD A NEW TRAINING RECORD", "New table."], table: ["COURSE EXPIRY DETAILS", "Expiry overview."] };
  $("#page-kicker").textContent = titles[page][0];
  $("#page-title").textContent = page === "overview" ? `Good to see you, ${(state.user?.name || "").split(" ")[0] || ""}.`.replace(/, \./, ".") : titles[page][1];
  $("#header-upload").classList.toggle("hidden", page === "upload");
  $$(".side-link").forEach(link => link.classList.toggle("active", link.dataset.page === page));
  if (page === "overview") refreshOverview();
  if (page === "history") renderHistory();
}

$$('.side-link,[data-page="history"]').forEach(button => button.addEventListener("click", () => showPage(button.dataset.page)));
$("#header-upload").addEventListener("click", () => openUpload());
$("#back-to-overview").addEventListener("click", () => showPage("overview"));
$("#table-back").addEventListener("click", () => showPage("overview"));

function dateStatus(dateString) {
  if (!dateString) return "unknown";
  const [year, month, day] = dateString.split("-").map(Number);
  const expiry = new Date(year, month - 1, day); const now = new Date(); now.setHours(0, 0, 0, 0);
  const days = Math.ceil((expiry - now) / 86400000);
  if (days < 0) return "expired";
  if (days <= 60) return "soon";
  return "current";
}

function statusText(status) { return ({ current: "In date", soon: "Due soon", expired: "Expired", unknown: "Not found" })[status]; }
function fmtDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { day: "2-digit", month: "short", year: "numeric" }).format(new Date(year, month - 1, day));
}
function recordSort(a, b) { return new Date(b.createdAt) - new Date(a.createdAt); }

function refreshOverview() {
  const records = [...state.records].sort(recordSort);
  $("#stat-tables").textContent = String(records.length);
  const latest = records[0];
  const tracked = latest?.rows?.filter(row => row.expiryDate).length || 0;
  const attention = latest?.rows?.filter(row => ["soon", "expired"].includes(dateStatus(row.expiryDate))).length || 0;
  $("#stat-courses").innerHTML = `${tracked}<span>/22</span>`;
  $("#stat-attention").textContent = String(attention);
  $("#history-count").textContent = String(records.length);
  const host = $("#recent-table-host");
  if (!latest) {
    host.innerHTML = '<div class="empty-card"><span class="empty-icon">◫</span><h4>A clear page to begin with.</h4><p>Upload course certificates and build your first expiry table.</p><button class="button button-dark" id="first-upload">＋ Create your first table</button></div>';
    $("#first-upload").addEventListener("click", () => openUpload());
    return;
  }
  const previewRows = latest.rows.slice(0, 5).map(row => `<tr><td class="course-cell">${escapeHTML(row.course)}</td><td>${row.expiryDate ? fmtDate(row.expiryDate) : '<span class="date-empty">Not found</span>'}</td><td><span class="status ${dateStatus(row.expiryDate)}">${statusText(dateStatus(row.expiryDate))}</span></td></tr>`).join("");
  host.innerHTML = `<article class="mini-record"><div class="mini-record-head"><strong>${escapeHTML(latest.title)}</strong><span>${formatCreated(latest.createdAt)}</span></div><div class="responsive-table"><table class="mini-record"><thead><tr><th>COURSE</th><th>EXPIRY DATE</th><th>STATUS</th></tr></thead><tbody>${previewRows}</tbody></table></div><div class="mini-more"><button id="open-latest">Open full table ↗</button></div></article>`;
  $("#open-latest").addEventListener("click", () => openRecord(latest.id));
}

function formatCreated(value) { return new Intl.DateTimeFormat(undefined, { day: "2-digit", month: "long", year: "numeric" }).format(new Date(value)); }
function escapeHTML(text) { return String(text ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }

function renderHistory() {
  const list = $("#history-list"); const records = [...state.records].sort(recordSort);
  $("#history-count").textContent = String(records.length);
  if (!records.length) { list.innerHTML = '<div class="empty-card"><span class="empty-icon">◷</span><h4>No saved tables yet.</h4><p>Your completed tables will be kept here for easy reference.</p><button class="button button-dark" id="history-upload">＋ Start a table</button></div>'; $("#history-upload").addEventListener("click", () => openUpload()); return; }
  list.innerHTML = records.map(record => {
    const tracked = record.rows.filter(row => row.expiryDate).length;
    return `<article class="history-row"><div class="history-symbol">◫</div><div class="history-main"><strong>${escapeHTML(record.title)}</strong><small>${formatCreated(record.createdAt)} · ${record.sourceFiles.length} photo${record.sourceFiles.length === 1 ? "" : "s"}</small></div><div class="history-stat">${tracked} / 22 dates</div><button class="history-open" data-open="${record.id}">Open table ↗</button><button class="history-delete" data-delete="${record.id}" title="Delete table" aria-label="Delete ${escapeHTML(record.title)}">×</button></article>`;
  }).join("");
  $$('[data-open]', list).forEach(button => button.addEventListener("click", () => openRecord(button.dataset.open)));
  $$('[data-delete]', list).forEach(button => button.addEventListener("click", async () => {
    const record = state.records.find(item => item.id === button.dataset.delete);
    if (!record || !window.confirm(`Delete “${record.title}” from your saved tables?`)) return;
    try { await api(`/api/records/${encodeURIComponent(record.id)}`, { method: "DELETE" }); state.records = state.records.filter(item => item.id !== record.id); renderHistory(); refreshOverview(); notify("Table deleted from your private history."); }
    catch (error) { notify(error.message); }
  }));
}

function openRecord(id) {
  const record = state.records.find(item => item.id === id);
  if (!record) return;
  state.currentRecord = structuredClone(record); state.editing = false; state.editBaseline = null;
  renderRecord(); showPage("table");
}

function renderRecord() {
  const record = state.currentRecord; if (!record) return;
  $("#table-heading").textContent = record.title;
  $("#table-meta").textContent = `Created ${formatCreated(record.createdAt)} · ${record.sourceFiles.length} source photo${record.sourceFiles.length === 1 ? "" : "s"}`;
  $("#table-count").textContent = `· ${record.rows.length} courses`;
  const counts = record.rows.reduce((acc, row) => { acc[dateStatus(row.expiryDate)]++; return acc; }, { current: 0, soon: 0, expired: 0, unknown: 0 });
  $("#record-summary").innerHTML = `<span class="summary-pill"><strong>${counts.current}</strong> in date</span><span class="summary-pill attention"><strong>${counts.soon}</strong> due soon</span><span class="summary-pill expired"><strong>${counts.expired}</strong> expired</span><span class="summary-pill"><strong>${counts.unknown}</strong> need a date</span>`;
  $("#course-rows").innerHTML = record.rows.map((row, index) => {
    const status = dateStatus(row.expiryDate);
    return `<tr><td class="course-cell">${escapeHTML(row.course)}</td><td>${state.editing ? `<input type="date" class="date-editor" data-edit-row="${index}" value="${escapeHTML(row.expiryDate || "")}" aria-label="Expiry date for ${escapeHTML(row.course)}" />` : row.expiryDate ? `<span class="date-value">${fmtDate(row.expiryDate)}</span>` : '<span class="date-empty">Not found</span>'}</td><td><span class="status ${status}">${statusText(status)}</span></td></tr>`;
  }).join("");
  $("#edit-table").classList.toggle("hidden", state.editing);
  $("#cancel-edit").classList.toggle("hidden", !state.editing);
  $("#save-edit").classList.toggle("hidden", !state.editing);
  $("#save-edit").disabled = true;
  $("#review-notes").classList.toggle("hidden", !record.warnings?.length);
  $("#warning-list").innerHTML = (record.warnings || []).map(item => `<li>${escapeHTML(item)}</li>`).join("");
  if (state.editing) $$('[data-edit-row]').forEach(input => input.addEventListener("input", () => {
    state.currentRecord.rows[Number(input.dataset.editRow)].expiryDate = input.value || null;
    $("#save-edit").disabled = JSON.stringify(state.currentRecord.rows) === state.editBaseline;
    renderTableStatusesOnly();
  }));
}

function renderTableStatusesOnly() {
  const rows = $$("#course-rows tr");
  rows.forEach((tr, index) => { const status = dateStatus(state.currentRecord.rows[index].expiryDate); const cell = tr.querySelector("td:last-child"); cell.innerHTML = `<span class="status ${status}">${statusText(status)}</span>`; });
}

$("#edit-table").addEventListener("click", () => { state.editBaseline = JSON.stringify(state.currentRecord.rows); state.editing = true; renderRecord(); });
$("#cancel-edit").addEventListener("click", () => { if (state.editBaseline) state.currentRecord.rows = JSON.parse(state.editBaseline); state.editing = false; state.editBaseline = null; renderRecord(); });
$("#save-edit").addEventListener("click", async () => {
  const button = $("#save-edit"); button.disabled = true; button.textContent = "Saving…";
  try {
    const result = await api(`/api/records/${encodeURIComponent(state.currentRecord.id)}`, { method: "PUT", body: JSON.stringify({ title: state.currentRecord.title, rows: state.currentRecord.rows, warnings: state.currentRecord.warnings }) });
    state.currentRecord = result.record;
    state.records = state.records.map(item => item.id === result.record.id ? result.record : item);
    state.editing = false; state.editBaseline = null; renderRecord(); notify("Your changes are saved.");
  } catch (error) { button.disabled = false; button.textContent = "Save changes"; notify(error.message); }
});

$("#export-table").addEventListener("click", () => {
  const record = state.currentRecord; if (!record) return;
  const rows = [["Course", "Expiry date", "Status"], ...record.rows.map(row => [row.course, row.expiryDate || "", statusText(dateStatus(row.expiryDate))])];
  if (record.warnings?.length) { rows.push([], ["Review notes"], ...record.warnings.map(warning => [warning])); }
  const csv = "\uFEFF" + rows.map(row => row.map(value => { const text = String(value); const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; return `"${safe.replace(/"/g, '""')}"`; }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = `meridian-${record.createdAt.slice(0, 10)}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});

function openUpload() {
  state.files.forEach(item => URL.revokeObjectURL(item.url)); state.files = [];
  $("#file-list").innerHTML = ""; $("#photo-input").value = ""; $("#create-table").disabled = true;
  showPage("upload");
}

function addFiles(fileList) {
  const files = [...fileList];
  for (const file of files) {
    if (!file.type.startsWith("image/")) { notify(`${file.name} is not an image file.`); continue; }
    if (file.size > 12 * 1024 * 1024) { notify(`${file.name} is over 12 MB. Choose a smaller image.`); continue; }
    if (state.files.length >= 24) { notify("You can add up to 24 photos to one table."); break; }
    state.files.push({ file, url: URL.createObjectURL(file), id: crypto.randomUUID() });
  }
  renderFileList();
}

function renderFileList() {
  $("#file-list").innerHTML = state.files.map(item => `<div class="file-item"><img class="file-thumb" src="${item.url}" alt="" /><span class="file-name">${escapeHTML(item.file.name)}</span><span class="file-size">${(item.file.size / 1024 / 1024).toFixed(1)} MB</span><button type="button" class="remove-file" data-remove-file="${item.id}" title="Remove photo" aria-label="Remove ${escapeHTML(item.file.name)}">×</button></div>`).join("");
  $("#create-table").disabled = !state.files.length;
  $$('[data-remove-file]').forEach(button => button.addEventListener("click", () => { const removed = state.files.find(item => item.id === button.dataset.removeFile); if (removed) URL.revokeObjectURL(removed.url); state.files = state.files.filter(item => item.id !== button.dataset.removeFile); renderFileList(); }));
}

$("#photo-input").addEventListener("change", event => addFiles(event.target.files));
const dropzone = $("#dropzone");
dropzone.addEventListener("dragover", event => { event.preventDefault(); dropzone.classList.add("dragging"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragging"));
dropzone.addEventListener("drop", event => { event.preventDefault(); dropzone.classList.remove("dragging"); addFiles(event.dataTransfer.files); });

function normalized(text) { return String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " "); }
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length; if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const current = [i]; for (let j = 1; j <= b.length; j++) current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); previous = current; }
  return previous[b.length];
}
function charSimilarity(a, b) { return 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1); }
function tokenSimilarity(alias, text) {
  const a = alias.split(" ").filter(word => word.length > 1); const b = text.split(" ").filter(word => word.length > 1);
  if (!a.length || !b.length) return 0;
  const matchScore = (word, list) => Math.max(...list.map(candidate => charSimilarity(word, candidate)));
  const recall = a.reduce((sum, word) => sum + matchScore(word, b), 0) / a.length;
  const precision = b.reduce((sum, word) => sum + matchScore(word, a), 0) / b.length;
  return precision + recall ? 2 * precision * recall / (precision + recall) : 0;
}
function scoreAlias(aliasValue, textValue) {
  const alias = normalized(aliasValue); const text = normalized(textValue);
  if (!alias || !text) return 0;
  if (text.includes(alias)) return 1;
  const tokens = text.split(" "); const target = alias.split(" "); let best = tokenSimilarity(alias, text) * 0.86;
  const sizes = [...new Set([Math.max(1, target.length - 1), target.length, target.length + 1])];
  for (const size of sizes) for (let i = 0; i <= tokens.length - size; i++) {
    const window = tokens.slice(i, i + size).join(" ");
    best = Math.max(best, charSimilarity(alias, window) * 0.68 + tokenSimilarity(alias, window) * 0.32, tokenSimilarity(alias, window) * 0.88);
  }
  return best;
}

function makeLineCandidates(lines) {
  const candidates = [];
  lines.forEach((line, index) => {
    const y = ((line.bbox?.y0 ?? index * 20) + (line.bbox?.y1 ?? index * 20 + 15)) / 2;
    if (line.text?.trim()) candidates.push({ text: line.text.trim(), y, lineIndex: index });
    const next = lines[index + 1];
    if (next?.text?.trim() && normalized(line.text).length < 48) {
      const nextY = ((next.bbox?.y0 ?? (index + 1) * 20) + (next.bbox?.y1 ?? (index + 1) * 20 + 15)) / 2;
      candidates.push({ text: `${line.text.trim()} ${next.text.trim()}`, y: (y + nextY) / 2, lineIndex: index });
    }
  });
  return candidates;
}

function courseHits(lines) {
  const hitMap = new Map(COURSES.map(course => [course.name, []])); const ambiguities = [];
  lines.forEach(line => {
    const ranked = COURSES.map(course => ({ course, score: Math.max(...course.aliases.map(alias => scoreAlias(alias, line.text))) })).sort((a, b) => b.score - a.score);
    if (ranked[0]?.score < 0.57) return;
    const close = ranked[1] && ranked[1].score >= 0.57 && ranked[0].score - ranked[1].score < 0.07;
    hitMap.get(ranked[0].course.name).push({ ...line, score: ranked[0].score });
    if (close) ambiguities.push(`A course title in the photo was close to both “${ranked[0].course.name}” and “${ranked[1].course.name}”. Please confirm the match.`);
  });
  return { hitMap, ambiguities };
}

const monthNames = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
function validDate(year, month, day) {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` : null;
}
function parseDateMatch(raw, index, text) {
  const value = raw.trim(); let match; let date = null;
  if ((match = value.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/))) date = validDate(Number(match[3]), Number(match[2]), Number(match[1]));
  else if ((match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) date = validDate(Number(match[1]), Number(match[2]), Number(match[3]));
  else if ((match = value.match(/^(\d{1,2})\s+([a-zA-Z]+)[.,]?\s+(\d{4})$/))) date = validDate(Number(match[3]), monthNames[match[2].toLowerCase()] || 0, Number(match[1]));
  else if ((match = value.match(/^([a-zA-Z]+)\s+(\d{1,2})[.,]?\s+(\d{4})$/))) date = validDate(Number(match[3]), monthNames[match[1].toLowerCase()] || 0, Number(match[2]));
  if (!date) return null;
  const context = text.slice(Math.max(0, index - 45), Math.min(text.length, index + value.length + 45)).toLowerCase();
  const explicit = /expir|valid\s*(until|to|through)|renew(?:al|s)?\s*(date|by|until)|due\s*(date|by)|revalid/.test(context);
  const ambiguous = /^\d{1,2}[./-]\d{1,2}[./-]\d{4}$/.test(value) && Number(value.split(/[./-]/)[0]) <= 12 && Number(value.split(/[./-]/)[1]) <= 12;
  return { date, explicit, ambiguous, raw: value };
}
function extractDates(line) {
  const found = []; const patterns = [/\b\d{1,2}[./-]\d{1,2}[./-]\d{4}\b/g, /\b\d{4}-\d{1,2}-\d{1,2}\b/g, /\b\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[.,]?\s+\d{4}\b/gi, /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}[.,]?\s+\d{4}\b/gi];
  for (const pattern of patterns) for (const match of line.text.matchAll(pattern)) { const parsed = parseDateMatch(match[0], match.index, line.text); if (parsed && !found.some(item => item.date === parsed.date)) found.push({ ...parsed, y: line.y }); }
  return found;
}

function selectDateForHit(hit, dateCandidates) {
  if (!dateCandidates.length) return { selected: null, conflict: false, ambiguous: false };
  const nearest = [...dateCandidates].map(candidate => ({ candidate, distance: Math.abs(candidate.y - hit.y) })).filter(item => item.distance <= 145).sort((a, b) => {
    const explicitDiff = Number(b.candidate.explicit) - Number(a.candidate.explicit);
    return explicitDiff || a.distance - b.distance;
  });
  if (!nearest.length) return { selected: null, conflict: false, ambiguous: false };
  const explicit = nearest.filter(item => item.candidate.explicit);
  let usable = explicit.length ? explicit : nearest;
  usable = usable.filter(item => item.distance <= (item.candidate.explicit ? 240 : 100));
  if (!usable.length) return { selected: null, conflict: false, ambiguous: false };
  const closestDistance = usable[0].distance;
  const peers = usable.filter(item => item.distance <= closestDistance + 3 && item.candidate.explicit === usable[0].candidate.explicit);
  const values = [...new Set(peers.map(item => item.candidate.date))];
  return { selected: usable[0].candidate, conflict: values.length > 1, ambiguous: usable[0].candidate.ambiguous };
}

async function getOCRWorker(progress) {
  if (!window.__meridianWorkerPromise) window.__meridianWorkerPromise = (async () => {
    const module = await import("https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js");
    return module.createWorker("eng", 1, { logger: message => progress(message) });
  })();
  return window.__meridianWorkerPromise;
}

function setLoading(percent, message, fileName = "") { $("#loading-progress").style.width = `${Math.max(6, Math.min(100, percent))}%`; $("#loading-message").textContent = message; $("#loading-file").textContent = fileName; }

async function recognizePhotos() {
  const allHits = new Map(COURSES.map(course => [course.name, []])); const warnings = []; let worker; let activeIndex = 0; let activeName = "";
  const progress = message => { if (message.status === "recognizing text") setLoading(8 + activeIndex / state.files.length * 72 + (message.progress || 0) * (72 / state.files.length), `Reading photo ${activeIndex + 1} of ${state.files.length}…`, activeName); };
  worker = await getOCRWorker(progress);
  for (let index = 0; index < state.files.length; index++) {
    const item = state.files[index];
    activeIndex = index; activeName = item.file.name;
    setLoading(5 + index / state.files.length * 75, `Reading photo ${index + 1} of ${state.files.length}…`, item.file.name);
    const result = await worker.recognize(item.file);
    const lines = makeLineCandidates(result.data.lines || []);
    if (!lines.length) { warnings.push(`No readable text was found in “${item.file.name}”. Try a sharper, brighter photo.`); continue; }
    const { hitMap, ambiguities } = courseHits(lines); warnings.push(...ambiguities);
    const dateCandidates = (result.data.lines || []).flatMap((line, lineIndex) => {
      const y = ((line.bbox?.y0 ?? lineIndex * 20) + (line.bbox?.y1 ?? lineIndex * 20 + 15)) / 2;
      return extractDates({ text: line.text || "", y });
    });
    for (const [course, hits] of hitMap.entries()) for (const hit of hits) {
      const choice = selectDateForHit(hit, dateCandidates);
      allHits.get(course).push({ date: choice.selected?.date || null, confidence: hit.score, source: item.file.name, conflict: choice.conflict, ambiguousDate: choice.ambiguous });
    }
  }
  const rows = COURSES.map(course => {
    const choices = allHits.get(course.name);
    if (!choices.length) return { course: course.name, expiryDate: null, confidence: 0, source: null };
    const distinct = [...new Set(choices.map(choice => choice.date).filter(Boolean))];
    if (distinct.length > 1) warnings.push(`“${course.name}” appears with different expiry dates (${distinct.map(fmtDate).join(" and ")}). Please compare the source photos.`);
    if (choices.some(choice => choice.conflict)) warnings.push(`More than one nearby date was found for “${course.name}”. Please verify its expiry date.`);
    if (choices.some(choice => choice.ambiguousDate)) warnings.push(`A date for “${course.name}” uses a numeric format that can be read more than one way. Please verify it.`);
    if (!distinct.length) warnings.push(`The course name “${course.name}” was recognized, but no nearby expiry date was clear.`);
    if (choices.some(choice => choice.confidence < 0.76)) warnings.push(`The course name match for “${course.name}” was uncertain. Please confirm it against the certificate.`);
    return { course: course.name, expiryDate: distinct[0] || null, confidence: Math.max(...choices.map(choice => choice.confidence)), source: choices[0].source };
  });
  if (!rows.some(row => row.expiryDate)) warnings.push("No clear expiry dates were extracted. Check photo quality and edit the table by hand after reviewing the certificates.");
  return { rows, warnings: [...new Set(warnings)] };
}

$("#create-table").addEventListener("click", async () => {
  if (!state.files.length) return;
  $("#loading-overlay").classList.remove("hidden"); $("#loading-progress").style.width = "5%"; $("#loading-title").textContent = "Reading your records.";
  try {
    const { rows, warnings } = await recognizePhotos();
    setLoading(88, "Organising the course register…");
    const title = `Training expiry check · ${new Intl.DateTimeFormat(undefined, { day: "2-digit", month: "short", year: "numeric" }).format(new Date())}`;
    const result = await api("/api/records", { method: "POST", body: JSON.stringify({ title, sourceFiles: state.files.map(item => item.file.name), rows, warnings }) });
    state.records.unshift(result.record); state.currentRecord = structuredClone(result.record); state.editing = false;
    $("#history-count").textContent = String(state.records.length);
    setLoading(100, "Your table is ready.");
    state.files.forEach(item => URL.revokeObjectURL(item.url)); state.files = [];
    await new Promise(resolve => setTimeout(resolve, 320)); $("#loading-overlay").classList.add("hidden"); renderRecord(); showPage("table");
  } catch (error) {
    $("#loading-overlay").classList.add("hidden");
    if (error.message.includes("Failed to fetch") || error.message.includes("import")) notify("Photo reading needs an internet connection for the OCR engine. Your photos remain on this device.");
    else notify(error.message);
  }
});

function notify(message) {
  const toast = $("#toast"); toast.textContent = message; toast.classList.remove("hidden"); clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => toast.classList.add("hidden"), 4500);
}

async function initialize() {
  try { const result = await api("/api/session"); if (result.user) { state.user = result.user; await loadRecords(); showWorkspace(); } }
  catch { /* The welcome and setup instructions remain available while the server is offline. */ }
}
initialize();

