const DB_NAME = "squad_manager_db";
const DB_VERSION = 3; // Tăng version để áp dụng schema thanh_vien gọn (id, ten_thanh_vien, chuc_vu)
const STORES = [
  "thanh_vien",
  "cap_tham_gia_lam_viec",
  "cong_viec",
  "phan_viec",
  "thoi_gian_truc",
  "cap_truc_gac",
  "phan_truc_gac",
  "thoi_gian_nghi",
  "cap_truc_le",
  "phan_nghi_le",
  "meta"
];

const DEFAULT_MEMBERS = [
  { ten_thanh_vien: "Hoàng Văn Toản", chuc_vu: "Tiểu đội trưởng" },
  { ten_thanh_vien: "Nguyễn Vũ Duy", chuc_vu: "Tiểu đội phó" },
  { ten_thanh_vien: "Quách Văn An", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Phạm Văn Cường", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Phạm Văn Tùng", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Nguyễn Đức Duy", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Phan Thanh Tình", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Võ Huệ Phước", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Nghiêm Văn Minh", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Lê Tất Thịnh", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Kiều Đặng Bảo Sơn", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Bùi Minh Quang", chuc_vu: "Học viên" }
];

let db;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      STORES.forEach((name) => {
        if (d.objectStoreNames.contains(name)) {
          d.deleteObjectStore(name);
        }
        d.createObjectStore(name, { keyPath: "id", autoIncrement: true });
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const txStore = (store, mode = "readonly") =>
  db.transaction(store, mode).objectStore(store);

const getAll = (store) =>
  new Promise((res, rej) => {
    const r = txStore(store).getAll();
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

const putItem = (store, item) =>
  new Promise((res, rej) => {
    const r = txStore(store, "readwrite").put(item);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

const clearStore = (store) =>
  new Promise((res, rej) => {
    const r = txStore(store, "readwrite").clear();
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });

const deleteItem = (store, id) =>
  new Promise((res, rej) => {
    const r = txStore(store, "readwrite").delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });

async function seedDefaultPairFromMembers(members) {
  const pairs = await getAll("cap_tham_gia_lam_viec");
  if (pairs.length > 0) return;

  const row = { ten_nhom: "Tiểu đội mặc định (tối đa 12)" };
  for (let i = 1; i <= 12; i++) {
    row[`id_tv${i}`] = members[i - 1]?.id ?? null;
  }
  await putItem("cap_tham_gia_lam_viec", row);
}

async function seedIfEmpty() {
  let members = await getAll("thanh_vien");
  if (members.length === 0) {
    for (const m of DEFAULT_MEMBERS) {
      await putItem("thanh_vien", {
        ten_thanh_vien: m.ten_thanh_vien,
        chuc_vu: m.chuc_vu
      });
    }
    members = await getAll("thanh_vien");
  }

  await seedDefaultPairFromMembers(members);

  const tasks = await getAll("cong_viec");
  if (tasks.length === 0) {
    await putItem("cong_viec", {
      id_ctgcv: 1,
      chi_tiet: "Công việc tiểu đội hằng ngày"
    });
  }

  const meta = await getAll("meta");
  if (!meta.find((m) => m.id === "cursor")) {
    await putItem("meta", { id: "cursor", index: 0 });
  }
}

// --- Tiện ích giao diện ---
const $ = (id) => document.getElementById(id);

const ICONS = {
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>'
};

let toastTimer;
function toast(message, type = "ok") {
  const el = $("toast");
  el.textContent = message;
  el.dataset.type = type;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), type === "error" ? 5000 : 3200);
}

function askConfirm(title, text, okLabel) {
  const dlg = $("confirm");
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-ok").textContent = okLabel;
  dlg.returnValue = "";
  dlg.showModal();
  return new Promise((res) => {
    dlg.addEventListener("close", () => res(dlg.returnValue === "ok"), { once: true });
  });
}

// Tên gọi ngắn: lấy chữ cuối, nếu trùng thì thêm chữ cái đầu của tên đệm (V.Duy, Đ.Duy)
function shortNames(members) {
  const parts = members.map((m) => String(m.ten_thanh_vien || "?").trim().split(/\s+/));
  const count = {};
  parts.forEach((p) => { const k = p.at(-1); count[k] = (count[k] || 0) + 1; });
  return Object.fromEntries(members.map((m, i) => {
    const p = parts[i];
    const last = p.at(-1);
    return [m.id, count[last] > 1 && p.length > 1 ? `${p.at(-2)[0]}.${last}` : last];
  }));
}

// --- Tabs ---
document.querySelectorAll(".tab").forEach((btn, i) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-pressed", String(b === btn));
    });
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    document.querySelector(".tabs").style.setProperty("--tab", i);
    $(`tab-${btn.dataset.tab}`).classList.add("active");
    window.scrollTo({ top: 0 });
    refreshAll();
  });
});

// --- Giao diện sáng / tối ---
$("btn-theme").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch {}
});

// --- Backup / Restore JSON ---
$("btn-export").addEventListener("click", async () => {
  const payload = {
    schema: "tieu_doi_v2",
    exported_at: new Date().toISOString(),
    stores: {}
  };
  for (const s of STORES) payload.stores[s] = await getAll(s);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tieu-doi-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("Đã xuất file sao lưu.");
});

$("file-import").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data?.stores || typeof data.stores !== "object") {
      throw new Error("File JSON không hợp lệ");
    }
    for (const s of STORES) {
      if (!Array.isArray(data.stores[s])) continue;
      await clearStore(s);
      for (const row of data.stores[s]) {
        if (s === "thanh_vien") {
          await putItem(s, {
            ...(row.id ? { id: Number(row.id) } : {}),
            ten_thanh_vien: row.ten_thanh_vien ?? row.ho_ten ?? "",
            chuc_vu: row.chuc_vu ?? "Học viên"
          });
        } else {
          await putItem(s, row);
        }
      }
    }
    resetDraft();
    await refreshAll();
    toast("Đã khôi phục dữ liệu.");
  } catch (err) {
    toast(`Không nhập được file: ${err.message}`, "error");
  } finally {
    e.target.value = "";
  }
});

// --- Form Thành viên (chỉ id, ten_thanh_vien, chuc_vu) ---
const mForm = $("member-form");
const mNameInput = $("m-name");
const mRoleInput = $("m-role");
const mIdInput = $("m-id");

mForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const idVal = mIdInput.value;
  const record = {
    ten_thanh_vien: mNameInput.value.trim(),
    chuc_vu: mRoleInput.value.trim()
  };
  if (idVal) record.id = Number(idVal);
  const id = await putItem("thanh_vien", record);
  if (!idVal) await addToDefaultGroup(id);
  resetMemberForm();
  await refreshAll();
  toast(idVal ? "Đã cập nhật thành viên." : `Đã thêm ${record.ten_thanh_vien}.`);
});

// Người mới vào chỗ trống đầu tiên của nhóm mặc định, nếu không sẽ không bao giờ tới lượt
async function addToDefaultGroup(id) {
  const [pairs, members] = await Promise.all([getAll("cap_tham_gia_lam_viec"), getAll("thanh_vien")]);
  const group = pairs[0];
  if (!group) return;
  const alive = new Set(members.map((m) => m.id));
  for (let i = 1; i <= 12; i++) {
    if (!alive.has(Number(group[`id_tv${i}`]))) {
      group[`id_tv${i}`] = id;
      await putItem("cap_tham_gia_lam_viec", group);
      return;
    }
  }
}

function resetMemberForm() {
  mForm.reset();
  mIdInput.value = "";
  $("m-title").textContent = "Thêm thành viên";
  $("m-cancel").hidden = true;
}

$("m-cancel").onclick = resetMemberForm;

async function renderMembers() {
  const [list, assigns] = await Promise.all([getAll("thanh_vien"), getAll("phan_viec")]);
  list.sort((a, b) => a.id - b.id);
  const short = shortNames(list);
  const done = {};
  assigns.forEach((a) => { done[a.id_tv] = (done[a.id_tv] || 0) + 1; });
  $("member-count").textContent = `${list.length} người`;
  $("member-list").innerHTML = list.map((m, i) => `
    <div class="card" style="--i:${i}">
      <span class="avatar">${escapeHtml(short[m.id])}</span>
      <div class="card-body">
        <strong>${escapeHtml(m.ten_thanh_vien)}</strong>
        <div class="meta">${escapeHtml(m.chuc_vu)} · đã làm ${done[m.id] || 0} lần</div>
      </div>
      <div class="actions">
        <button class="icon-btn" data-edit="${m.id}" aria-label="Sửa ${escapeHtml(m.ten_thanh_vien)}">${ICONS.edit}</button>
        <button class="icon-btn danger" data-remove="${m.id}" aria-label="Xóa ${escapeHtml(m.ten_thanh_vien)}">${ICONS.trash}</button>
      </div>
    </div>
  `).join("") || `<p class="empty">Chưa có ai. Thêm người đầu tiên ở khung phía trên.</p>`;
}

$("member-list").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (btn?.dataset.edit) editMember(Number(btn.dataset.edit));
  if (btn?.dataset.remove) removeMember(Number(btn.dataset.remove));
});

async function editMember(id) {
  const m = (await getAll("thanh_vien")).find((x) => x.id === id);
  if (!m) return;
  mIdInput.value = m.id;
  mNameInput.value = m.ten_thanh_vien;
  mRoleInput.value = m.chuc_vu;
  $("m-title").textContent = "Sửa thành viên";
  $("m-cancel").hidden = false;
  mForm.scrollIntoView({ block: "center", behavior: "smooth" });
  mNameInput.focus({ preventScroll: true });
}

async function removeMember(id) {
  const m = (await getAll("thanh_vien")).find((x) => x.id === id);
  if (!m) return;
  const ok = await askConfirm(`Xóa ${m.ten_thanh_vien}?`, "Người này sẽ ra khỏi vòng phân việc. Lịch sử phân việc cũ vẫn được giữ.", "Xóa");
  if (!ok) return;
  await deleteItem("thanh_vien", id);
  if (Number(mIdInput.value) === id) resetMemberForm();
  await refreshAll();
  toast(`Đã xóa ${m.ten_thanh_vien}.`);
}

// --- Form Công việc ---
const tForm = $("task-form");
tForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const idVal = $("t-id").value;
  const record = {
    id_ctgcv: Number($("t-pair").value),
    chi_tiet: $("t-detail").value.trim()
  };
  if (idVal) record.id = Number(idVal);
  await putItem("cong_viec", record);
  resetTaskForm();
  await refreshAll();
  toast(idVal ? "Đã cập nhật công việc." : "Đã thêm công việc.");
});

function resetTaskForm() {
  tForm.reset();
  $("t-id").value = "";
  $("t-title").textContent = "Thêm công việc";
  $("t-cancel").hidden = true;
}

$("t-cancel").onclick = resetTaskForm;

async function renderTasks() {
  const [tasks, pairs] = await Promise.all([
    getAll("cong_viec"),
    getAll("cap_tham_gia_lam_viec")
  ]);
  const pairMap = Object.fromEntries(pairs.map((p) => [p.id, p]));
  const pairName = (p) => p?.ten_nhom || (p ? `Nhóm ${p.id}` : "Chưa có nhóm");

  const select = $("t-pair");
  const keep = select.value;
  select.innerHTML = pairs
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(pairName(p))}</option>`)
    .join("");
  if (pairs.some((p) => String(p.id) === keep)) select.value = keep;

  $("task-count").textContent = `${tasks.length} việc`;
  $("task-list").innerHTML = tasks.map((t, i) => `
    <div class="card" style="--i:${i}">
      <div class="card-body">
        <strong>${escapeHtml(t.chi_tiet)}</strong>
        <div class="meta">${escapeHtml(pairName(pairMap[t.id_ctgcv]))}</div>
      </div>
      <div class="actions">
        <button class="icon-btn" data-edit="${escapeHtml(t.id)}" aria-label="Sửa ${escapeHtml(t.chi_tiet)}">${ICONS.edit}</button>
        <button class="icon-btn danger" data-remove="${escapeHtml(t.id)}" aria-label="Xóa ${escapeHtml(t.chi_tiet)}">${ICONS.trash}</button>
      </div>
    </div>
  `).join("") || `<p class="empty">Chưa có việc nào. Thêm một việc để bắt đầu phân công.</p>`;
}

$("task-list").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (btn?.dataset.edit) editTask(Number(btn.dataset.edit));
  if (btn?.dataset.remove) removeTask(Number(btn.dataset.remove));
});

async function editTask(id) {
  const t = (await getAll("cong_viec")).find((x) => x.id === id);
  if (!t) return;
  $("t-id").value = t.id;
  $("t-pair").value = t.id_ctgcv;
  $("t-detail").value = t.chi_tiet;
  $("t-title").textContent = "Sửa công việc";
  $("t-cancel").hidden = false;
  tForm.scrollIntoView({ block: "center", behavior: "smooth" });
  $("t-detail").focus({ preventScroll: true });
}

async function removeTask(id) {
  const t = (await getAll("cong_viec")).find((x) => x.id === id);
  if (!t) return;
  const ok = await askConfirm(`Xóa việc “${t.chi_tiet}”?`, "Các lần đã phân việc này vẫn còn trong lịch sử, nhưng sẽ không còn tên việc.", "Xóa");
  if (!ok) return;
  await deleteItem("cong_viec", id);
  if (Number($("t-id").value) === id) resetTaskForm();
  await refreshAll();
  toast("Đã xóa công việc.");
}

/* --- Phân việc xoay vòng ---
 * Mỗi người có một số đếm "đã qua bao nhiêu lượt". Ai ít lượt nhất, đứng trước trong
 * danh sách, thì tới lượt trước. Nhờ vậy:
 *   - Không ai bị bận: chạy lần lượt 1, 2, 3... rồi quay vòng như trước.
 *   - Người làm thay được cộng một lượt, nên tới lượt mình thì bị bỏ qua đúng một lần.
 *   - Người bận chưa được cộng lượt, nên đứng đầu hàng ở lần phân sau (làm bù).
 *     Nếu chọn miễn lượt thì người bận cũng được cộng, không phải làm bù.
 * Lưu ở store "meta", bản ghi id = "luot": { dem: {id: số lượt}, no: [id còn nợ], truoc }.
 */
function extractPairMemberIds(pair, members) {
  const sortedIds = [...members].sort((a, b) => a.id - b.id).map((m) => m.id);
  if (!pair) return sortedIds;

  const validSet = new Set(sortedIds);
  const picked = [];
  for (let i = 1; i <= 12; i++) {
    const val = Number(pair[`id_tv${i}`]);
    if (val && validSet.has(val) && !picked.includes(val)) {
      picked.push(val);
    }
  }
  return picked.length ? picked : sortedIds;
}

function poolFor(task, pairs, members, usePair) {
  const sorted = [...members].sort((a, b) => a.id - b.id).map((m) => m.id);
  if (!usePair) return sorted;
  return extractPairMemberIds(pairs.find((p) => p.id === task?.id_ctgcv), members);
}

// Đọc số lượt. Dữ liệu cũ chỉ có con trỏ "cursor" thì đổi sang: ai đứng trước con trỏ coi như đã làm.
function loadTurns(metaList, members, pairs) {
  const saved = metaList.find((m) => m.id === "luot");
  const ids = members.map((m) => m.id);
  const dem = {};
  if (saved) {
    const known = ids.filter((id) => Number.isFinite(saved.dem?.[id]));
    const min = known.length ? Math.min(...known.map((id) => saved.dem[id])) : 0;
    ids.forEach((id) => { dem[id] = known.includes(id) ? saved.dem[id] : min; });
  } else {
    const pool = extractPairMemberIds(pairs[0], members);
    const index = (metaList.find((m) => m.id === "cursor")?.index ?? 0) % Math.max(1, pool.length);
    ids.forEach((id) => { dem[id] = 0; });
    pool.slice(0, index).forEach((id) => { dem[id] = 1; });
  }
  return { dem, no: (saved?.no || []).filter((id) => ids.includes(id)), truoc: saved?.truoc || null };
}

// Vòng hiện tại = số lượt ít nhất, không tính người đang nợ
function currentRound(pool, turns) {
  const normal = pool.filter((id) => !turns.no.includes(id));
  return Math.min(...(normal.length ? normal : pool).map((id) => turns.dem[id]));
}

function queueOrder(pool, turns) {
  return pool
    .map((id, i) => ({ id, i }))
    .sort((a, b) => turns.dem[a.id] - turns.dem[b.id] || a.i - b.i)
    .map((x) => x.id);
}

// Tính ai làm lần này. busy: Set người bận; chosen: Map(người bận -> người thay tự chọn)
function planAssignment(pool, turns, need, busy, chosen) {
  const order = queueOrder(pool, turns);
  const due = order.slice(0, need);
  const taken = new Set(due);
  const free = (id) => order.includes(id) && !busy.has(id) && !taken.has(id);

  const manual = new Map();
  for (const id of due) {
    const sub = chosen.get(id);
    if (busy.has(id) && sub && free(sub)) {
      manual.set(id, sub);
      taken.add(sub);
    }
  }
  const rows = due.map((id) => {
    if (!busy.has(id)) return { due: id, worker: id };
    let worker = manual.get(id);
    if (!worker) {
      worker = order.find(free) ?? null;
      if (worker) taken.add(worker);
    }
    return { due: id, worker };
  });
  return { rows, spare: order.filter(free), order };
}

function applyTurns(pool, turns, rows, makeUp) {
  const round = currentRound(pool, turns);
  const dem = { ...turns.dem };
  const no = new Set(turns.no);
  for (const r of rows) {
    dem[r.worker] += 1;
    if (r.worker === r.due) continue;
    if (makeUp) no.add(r.due);
    else dem[r.due] = Math.max(dem[r.due], round) + 1;
  }
  // Làm bù xong và đuổi kịp vòng, hoặc được miễn, thì hết nợ
  const worked = new Set(rows.map((r) => r.worker));
  const left = [...no].filter((id) => dem[id] < round || (dem[id] === round && !worked.has(id)));
  return { dem, no: left };
}

const draft = { busy: new Set(), chosen: new Map(), makeUp: true };
function resetDraft() {
  draft.busy.clear();
  draft.chosen.clear();
  draft.makeUp = true;
}

let view = null; // dữ liệu đang hiển thị ở tab Phân việc
let spin = 0;
let saving = false;

const needCount = () => Math.max(1, Math.floor(Number($("a-count").value)) || 1);

const aForm = $("assign-form");
aForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saving) return;
  if (!view?.task || view.plan.rows.some((r) => !r.worker)) return;
  saving = true;
  try {
    const { task, pool, turns, plan } = view;
    const next = applyTurns(pool, turns, plan.rows, draft.makeUp);
    const stamp = new Date().toISOString();
    await saveTogether(["phan_viec", "meta"], (tx) => {
      for (const r of plan.rows) {
        const row = {
          id_cv: task.id,
          id_tv: r.worker,
          tong_thanh_vien: plan.rows.length,
          created_at: stamp
        };
        if (r.worker !== r.due) row.thay_cho = r.due;
        tx.objectStore("phan_viec").put(row);
      }
      tx.objectStore("meta").put({
        id: "luot",
        ...next,
        truoc: { created_at: stamp, dem: turns.dem, no: turns.no }
      });
    });
    resetDraft();
    await refreshAll();
    toast(`Đã phân ${plan.rows.length} người cho “${task.chi_tiet}”.`);
  } catch (err) {
    toast(`Chưa lưu được: ${err.message}`, "error");
  } finally {
    saving = false;
  }
});

// Ghi nhiều store trong một giao dịch: hoặc lưu hết, hoặc không lưu gì
function saveTogether(stores, work) {
  return new Promise((res, rej) => {
    const tx = db.transaction(stores, "readwrite");
    tx.oncomplete = () => res();
    tx.onerror = tx.onabort = () => rej(tx.error || new Error("Lỗi lưu dữ liệu"));
    work(tx);
  });
}

async function undoLast() {
  if (saving) return;
  const back = view?.turns.truoc;
  if (!back) return;
  const ok = await askConfirm("Hoàn tác lần phân vừa rồi?", "Lần phân này bị xóa khỏi lịch sử và lượt của mọi người trở lại như trước.", "Hoàn tác");
  if (!ok) return;
  const rows = (await getAll("phan_viec")).filter((a) => a.created_at === back.created_at);
  await saveTogether(["phan_viec", "meta"], (tx) => {
    rows.forEach((r) => tx.objectStore("phan_viec").delete(r.id));
    tx.objectStore("meta").put({ id: "luot", dem: back.dem, no: back.no, truoc: null });
  });
  resetDraft();
  await refreshAll();
  toast("Đã hoàn tác.");
}

function toggleBusy(id) {
  if (draft.busy.has(id)) {
    draft.busy.delete(id);
    draft.chosen.delete(id);
  } else {
    draft.busy.add(id);
  }
  renderPlan();
}

$("dial").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) toggleBusy(Number(chip.dataset.id));
});
$("plan-list").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-busy]");
  if (btn) toggleBusy(Number(btn.dataset.busy));
});
$("plan-list").addEventListener("change", (e) => {
  if (!e.target.dataset.sub) return;
  draft.chosen.set(Number(e.target.dataset.sub), Number(e.target.value));
  renderPlan();
});
$("a-makeup").addEventListener("change", (e) => { draft.makeUp = e.target.checked; });
$("a-count").addEventListener("input", () => renderPlan());
$("a-count").addEventListener("change", () => {
  $("a-count").value = needCount();
  try { localStorage.setItem("so_nguoi", needCount()); } catch {}
});
$("a-task").addEventListener("change", () => renderAssignments());
$("a-use-pair").addEventListener("change", () => renderAssignments());
document.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => {
  const max = view?.pool.length || 1;
  $("a-count").value = Math.min(max, Math.max(1, needCount() + Number(b.dataset.step)));
  $("a-count").dispatchEvent(new Event("change"));
  renderPlan();
}));
$("assign-list").addEventListener("click", (e) => {
  if (e.target.closest("[data-undo]")) undoLast();
});

async function renderAssignments() {
  const [assigns, tasks, members, pairs, metaList] = await Promise.all([
    getAll("phan_viec"),
    getAll("cong_viec"),
    getAll("thanh_vien"),
    getAll("cap_tham_gia_lam_viec"),
    getAll("meta")
  ]);

  const select = $("a-task");
  const keep = select.value;
  select.innerHTML = tasks
    .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.chi_tiet)}</option>`)
    .join("");
  if (tasks.some((t) => String(t.id) === keep)) select.value = keep;

  const task = tasks.find((t) => String(t.id) === select.value);
  view = {
    task,
    names: Object.fromEntries(members.map((m) => [m.id, m.ten_thanh_vien])),
    short: shortNames(members),
    pool: poolFor(task, pairs, members, $("a-use-pair").checked),
    turns: loadTurns(metaList, members, pairs)
  };
  for (const id of [...draft.busy]) if (!view.names[id]) draft.busy.delete(id);

  renderPlan();
  renderHistory(assigns, tasks);
}

function renderPlan() {
  if (!view) return;
  const { pool, turns, names, short, task } = view;
  const need = needCount();
  const plan = view.plan = planAssignment(pool, turns, need, draft.busy, draft.chosen);
  const name = (id) => escapeHtml(names[id]);

  renderDial(plan);

  $("plan-list").innerHTML = plan.rows.map((r, i) => {
    const swapped = r.worker !== r.due;
    if (!swapped) {
      return `
        <li class="plan-row" style="--i:${i}">
          <span class="avatar">${escapeHtml(short[r.due])}</span>
          <strong class="card-body">${name(r.due)}</strong>
          <button type="button" class="busy-btn" data-busy="${r.due}">Báo bận</button>
        </li>`;
    }
    const options = [r.worker, ...plan.spare].filter(Boolean)
      .sort((a, b) => plan.order.indexOf(a) - plan.order.indexOf(b))
      .map((id) => `<option value="${id}" ${id === r.worker ? "selected" : ""}>${name(id)}</option>`)
      .join("");
    return `
      <li class="plan-row swapped" style="--i:${i}">
        <span class="avatar">${r.worker ? escapeHtml(short[r.worker]) : "?"}</span>
        <div class="card-body">
          <div class="meta"><s>${name(r.due)}</s> bận, người thay:</div>
          ${r.worker
            ? `<select data-sub="${r.due}" aria-label="Người thay ${name(r.due)}">${options}</select>`
            : `<strong class="warn">Hết người rảnh</strong>`}
        </div>
        <button type="button" class="busy-btn on" data-busy="${r.due}">Hết bận</button>
      </li>`;
  }).join("");

  const anySwap = plan.rows.some((r) => r.worker !== r.due);
  $("makeup-row").hidden = !anySwap;
  $("a-makeup").checked = draft.makeUp;

  let problem = "";
  if (!pool.length) problem = "Chưa có thành viên nào. Thêm người ở mục Thành viên.";
  else if (!task) problem = "Chưa có công việc nào. Thêm việc ở mục Công việc.";
  else if (need > pool.length) problem = `Cần ${need} người nhưng danh sách chỉ có ${pool.length}.`;
  else if (plan.rows.some((r) => !r.worker)) problem = "Không đủ người rảnh. Giảm số người hoặc bỏ bớt người bận.";
  $("plan-problem").textContent = problem;
  $("a-submit").disabled = Boolean(problem);
}

function renderDial(plan) {
  const { pool, turns, names, short } = view;
  const dial = $("dial");
  const n = pool.length;
  if (!n) {
    dial.innerHTML = "";
    $("dial-round").textContent = "Chưa có ai";
    $("dial-left").textContent = "";
    return;
  }

  // Giữ nguyên phần tử khi danh sách không đổi để chuyển động mượt
  const key = pool.join();
  if (dial.dataset.key !== key) {
    dial.dataset.key = key;
    dial.style.setProperty("--size", `${Math.min(17, (214 / n))}cqi`);
    dial.innerHTML = pool.map((id, i) =>
      `<button type="button" class="chip" data-id="${id}" style="--a:${(360 / n) * i}deg"><span></span></button>`
    ).join("");
  }

  const round = currentRound(pool, turns);
  const workers = new Map(plan.rows.map((r) => [r.worker, r.due]));
  const words = {
    busy: "đang bận", sub: "làm thay lần này", now: "làm lần này",
    done: "đã xong lượt", owe: "còn nợ lượt", wait: "chờ tới lượt"
  };
  dial.querySelectorAll(".chip").forEach((chip) => {
    const id = Number(chip.dataset.id);
    let state = "wait";
    if (draft.busy.has(id)) state = "busy";
    else if (workers.has(id)) state = workers.get(id) === id ? "now" : "sub";
    else if (turns.no.includes(id)) state = "owe";
    else if (turns.dem[id] > round) state = "done";
    chip.dataset.state = state;
    chip.firstElementChild.textContent = short[id];
    chip.setAttribute("aria-label", `${names[id]}, ${words[state]}. Bấm để ${state === "busy" ? "bỏ báo bận" : "báo bận"}`);
    chip.setAttribute("aria-pressed", String(state === "busy"));
  });

  // Xoay để người tới lượt đầu tiên nằm trên đỉnh, luôn quay theo một chiều
  const target = (360 - (360 / n) * pool.indexOf(plan.order[0])) % 360;
  const current = ((spin % 360) + 360) % 360;
  spin -= (current - target + 360) % 360;
  dial.style.setProperty("--spin", `${spin}deg`);

  $("dial-round").textContent = `Vòng ${round + 1}`;
  $("dial-left").textContent = `còn ${pool.filter((id) => turns.dem[id] <= round).length} người`;
}

function renderHistory(assigns, tasks) {
  const { names, turns } = view;
  const taskMap = Object.fromEntries(tasks.map((t) => [t.id, t]));
  const name = (id) => escapeHtml(names[id] || "Người đã xóa");
  const grouped = new Map();
  for (const a of assigns) {
    const key = `${a.created_at || ""}__${a.id_cv}__${a.tong_thanh_vien}`;
    if (!grouped.has(key)) grouped.set(key, { ...a, people: [] });
    grouped.get(key).people.push(a);
  }

  $("assign-list").innerHTML = [...grouped.values()].reverse().map((g, i) => {
    const when = g.created_at ? new Date(g.created_at) : null;
    const time = when && !isNaN(when)
      ? when.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })
      : "Không rõ thời gian";
    const people = g.people.map((p) =>
      `<li class="${p.thay_cho ? "swapped" : ""}">${name(p.id_tv)}${p.thay_cho ? ` <small>thay ${name(p.thay_cho)}</small>` : ""}</li>`
    ).join("");
    const undo = turns.truoc && turns.truoc.created_at === g.created_at
      ? `<button type="button" class="busy-btn" data-undo>Hoàn tác</button>` : "";
    return `
      <div class="card history" style="--i:${i}">
        <div class="card-body">
          <strong>${escapeHtml(taskMap[g.id_cv]?.chi_tiet || "Việc đã xóa")}</strong>
          <div class="meta">${time} · ${g.people.length} người</div>
          <ul class="people">${people}</ul>
        </div>
        ${undo}
      </div>`;
  }).join("") || `<p class="empty">Chưa phân việc lần nào. Lần phân đầu tiên sẽ hiện ở đây.</p>`;
}

try {
  const savedCount = Number(localStorage.getItem("so_nguoi"));
  if (savedCount > 0) $("a-count").value = savedCount;
} catch {}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

/* --- Trực gác ---
 * thoi_gian_truc: { id, bat_dau, ket_thuc }      cap_truc_gac: { id, id_tv1, id_tv2 }
 * phan_truc_gac:  { id, ngay, buoc, id_ctg, id_tgt, ... }  mỗi ca của một đêm là một dòng
 * "buoc" là số ca đã lùi: lần đầu 0, mỗi lần phân sau cộng 1. Cặp thứ p gác ca thứ p + buoc.
 */
const GUARD_SLOTS = [["17:00", "20:00"], ["20:00", "22:00"], ["22:00", "00:00"], ["00:00", "02:00"], ["02:00", "04:00"], ["04:00", "06:00"]];
const GUARD_PAIRS = [
  ["Phạm Văn Tùng", "Lê Tất Thịnh"],
  ["Quách Văn An", "Phan Thanh Tình"],
  ["Kiều Đặng Bảo Sơn", "Võ Huệ Phước"],
  ["Phạm Văn Cường", "Bùi Minh Quang"],
  ["Nguyễn Đức Duy", "Nghiêm Văn Minh"],
  ["Nguyễn Vũ Duy", "Hoàng Văn Toản"]
];

let guard = null; // dữ liệu đang hiển thị ở tab Trực gác
let guardSeeding = null;

function seedGuard() {
  guardSeeding ??= (async () => {
    const [slots, pairs, members] = await Promise.all(["thoi_gian_truc", "cap_truc_gac", "thanh_vien"].map(getAll));
    const idOf = (name) => members.find((m) => m.ten_thanh_vien === name)?.id ?? null;
    await saveTogether(["thoi_gian_truc", "cap_truc_gac"], (tx) => {
      if (!slots.length) GUARD_SLOTS.forEach(([bat_dau, ket_thuc]) => tx.objectStore("thoi_gian_truc").put({ bat_dau, ket_thuc }));
      if (!pairs.length) GUARD_PAIRS.forEach(([a, b]) => tx.objectStore("cap_truc_gac").put({ id_tv1: idOf(a), id_tv2: idOf(b) }));
    });
  })().finally(() => { guardSeeding = null; });
  return guardSeeding;
}

// Đêm gác bắt đầu từ chiều, nên ca sau 0h xếp sau ca buổi tối
const slotOrder = (s) => (Number(s.bat_dau.slice(0, 2)) * 60 + Number(s.bat_dau.slice(3)) + 720) % 1440;
const slotText = (s) => `${s.bat_dau}-${s.ket_thuc === "00:00" ? "24:00" : s.ket_thuc}`.replace(/:/g, "h");
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function planGuard(slots, pairs, step) {
  const n = pairs.length;
  return n ? slots.map((slot, i) => ({ slot, pair: pairs[(((i - step) % n) + n) % n] })) : [];
}

async function renderGuard() {
  const [slots, pairs, rows, members] = await Promise.all(["thoi_gian_truc", "cap_truc_gac", "phan_truc_gac", "thanh_vien"].map(getAll));
  slots.sort((a, b) => slotOrder(a) - slotOrder(b));
  pairs.sort((a, b) => a.id - b.id);
  members.sort((a, b) => a.id - b.id);
  const short = shortNames(members);
  const pairText = (p) => `${escapeHtml(short[p.id_tv1] || "Chưa chọn")} - ${escapeHtml(short[p.id_tv2] || "Chưa chọn")}`;

  const nights = new Map();
  rows.forEach((r) => nights.set(r.created_at, [...(nights.get(r.created_at) || []), r]));
  const last = [...nights.values()].at(-1)?.[0];
  const step = last ? last.buoc + 1 : 0;
  const plan = planGuard(slots, pairs, step);

  // Gợi ý đêm kế tiếp sau lần phân gần nhất
  if (!guard || guard.last?.id !== last?.id) {
    const next = last ? new Date(`${last.ngay}T12:00`) : new Date();
    if (last) next.setDate(next.getDate() + 1);
    $("g-date").value = localDate(next);
  }
  guard = { slots, pairs, members, plan, step, last, dates: new Set(rows.map((r) => r.ngay)) };

  const rowHtml = (slot, pair, i) => `<li class="guard-row" style="--i:${i}"><span class="guard-time">${escapeHtml(slotText(slot))}</span><strong>${pairText(pair)}</strong></li>`;
  $("guard-plan").innerHTML = plan.map((r, i) => rowHtml(r.slot, r.pair, i)).join("");
  const rest = pairs.filter((p) => !plan.some((r) => r.pair === p));
  $("guard-rest").innerHTML = rest.length ? `Nghỉ lần này: ${rest.map(pairText).join(", ")}` : "";

  $("guard-list").innerHTML = [...nights.values()].reverse().map((list, i) => `
    <div class="card history" style="--i:${i}">
      <div class="card-body">
        <strong>Đêm ${escapeHtml(list[0].ngay.split("-").reverse().join("/"))}</strong>
        <ul>${list.map((r, k) => rowHtml(r, r, k)).join("")}</ul>
      </div>
      ${i === 0 ? `<button type="button" class="busy-btn" data-undo-guard>Hoàn tác</button>` : ""}
    </div>`).join("") || `<p class="empty">Chưa phân gác đêm nào.</p>`;
  checkGuard();
}

function checkGuard() {
  const alive = new Set(guard.members.map((m) => m.id));
  let problem = "";
  if (guard.plan.some((r) => !alive.has(r.pair.id_tv1) || !alive.has(r.pair.id_tv2))) problem = "Có cặp chưa đủ 2 người. Bấm “Sửa ca” để chọn lại.";
  else if (guard.dates.has($("g-date").value)) problem = "Đêm này đã phân gác rồi. Chọn đêm khác.";
  $("guard-problem").textContent = problem;
  $("g-submit").disabled = Boolean(problem);
  return !problem;
}
$("g-date").addEventListener("input", checkGuard);

$("guard-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saving || !checkGuard()) return;
  saving = true;
  try {
    const { plan, step } = guard;
    const ngay = $("g-date").value;
    const created_at = new Date().toISOString();
    await saveTogether(["phan_truc_gac"], (tx) => plan.forEach(({ slot, pair }) => tx.objectStore("phan_truc_gac").put({
      ngay, buoc: step, id_ctg: pair.id, id_tgt: slot.id,
      // Lưu kèm người và giờ để sửa ca về sau không làm sai lịch sử
      id_tv1: pair.id_tv1, id_tv2: pair.id_tv2, bat_dau: slot.bat_dau, ket_thuc: slot.ket_thuc, created_at
    })));
    await renderGuard();
    toast("Đã phân gác. Lần tới mỗi cặp lùi xuống 1 ca.");
  } catch (err) {
    toast(`Chưa lưu được: ${err.message}`, "error");
  } finally {
    saving = false;
  }
});

$("guard-list").addEventListener("click", async (e) => {
  if (!e.target.closest("[data-undo-guard]")) return;
  const stamp = guard.last.created_at;
  if (!(await askConfirm("Hoàn tác đêm gác vừa phân?", "Đêm này bị xóa và các cặp trở lại ca trước đó.", "Hoàn tác"))) return;
  const rows = (await getAll("phan_truc_gac")).filter((r) => r.created_at === stamp);
  await saveTogether(["phan_truc_gac"], (tx) => rows.forEach((r) => tx.objectStore("phan_truc_gac").delete(r.id)));
  await renderGuard();
  toast("Đã hoàn tác.");
});

// --- Sửa thời gian trực và cặp trực gác ---
function addSlotRow(slot = { id: "", bat_dau: "", ket_thuc: "" }) {
  $("slot-rows").insertAdjacentHTML("beforeend", `
    <div class="setup-row" data-id="${escapeHtml(slot.id)}">
      <input type="time" value="${escapeHtml(slot.bat_dau)}" aria-label="Bắt đầu" required />
      <input type="time" value="${escapeHtml(slot.ket_thuc)}" aria-label="Kết thúc" required />
      <button type="button" class="icon-btn danger" data-drop aria-label="Xóa ca">${ICONS.trash}</button>
    </div>`);
}

$("g-setup").addEventListener("click", () => {
  const short = shortNames(guard.members);
  const pick = (id, label) => `<select aria-label="${label}"><option value="">Chọn người</option>${guard.members
    .map((m) => `<option value="${m.id}" ${m.id === id ? "selected" : ""}>${escapeHtml(short[m.id])}</option>`).join("")}</select>`;
  $("slot-rows").innerHTML = "";
  guard.slots.forEach(addSlotRow);
  $("pair-rows").innerHTML = guard.pairs.map((p, i) =>
    `<div class="setup-row" data-id="${escapeHtml(p.id)}">${pick(p.id_tv1, `Cặp ${i + 1}, người 1`)}${pick(p.id_tv2, `Cặp ${i + 1}, người 2`)}</div>`).join("");
  $("setup-problem").textContent = "";
  $("guard-dialog").showModal();
});
$("slot-add").addEventListener("click", () => addSlotRow());
$("setup-close").addEventListener("click", () => $("guard-dialog").close());
$("slot-rows").addEventListener("click", (e) => {
  if (e.target.closest("[data-drop]")) e.target.closest(".setup-row").remove();
});

$("guard-setup").addEventListener("submit", async (e) => {
  e.preventDefault();
  const read = (box) => [...$(box).children].map((row) => ({
    id: Number(row.dataset.id), v: [...row.querySelectorAll("input, select")].map((x) => x.value)
  }));
  const slots = read("slot-rows");
  const pairs = read("pair-rows");
  const people = pairs.flatMap((p) => p.v).filter(Boolean);
  const fail = (text) => { $("setup-problem").textContent = text; };
  if (!slots.length) return fail("Cần ít nhất 1 ca trực.");
  if (slots.some((s) => s.v[0] === s.v[1])) return fail("Có ca trùng giờ bắt đầu và kết thúc.");
  if (new Set(slots.map((s) => s.v[0])).size < slots.length) return fail("Có hai ca cùng giờ bắt đầu.");
  if (new Set(people).size < people.length) return fail("Có người đang nằm ở hai cặp.");
  try {
    await saveTogether(["thoi_gian_truc", "cap_truc_gac"], (tx) => {
      const store = tx.objectStore("thoi_gian_truc");
      guard.slots.filter((o) => !slots.some((s) => s.id === o.id)).forEach((o) => store.delete(o.id));
      slots.forEach(({ id, v }) => store.put({ ...(id ? { id } : {}), bat_dau: v[0], ket_thuc: v[1] }));
      pairs.forEach(({ id, v }) => tx.objectStore("cap_truc_gac").put({ id, id_tv1: Number(v[0]) || null, id_tv2: Number(v[1]) || null }));
    });
    $("guard-dialog").close();
    await renderGuard();
    toast("Đã lưu ca và cặp trực gác.");
  } catch (err) {
    fail(`Chưa lưu được: ${err.message}`);
  }
});

/* --- Đọc lịch trực của lớp từ ảnh ---
 * Ảnh được xử lý ngay trên máy, không gửi đi đâu. Lần đọc nào cũng cần mạng để tải bộ đọc chữ.
 * Lưu ở store "meta", bản ghi id = "lich_lop":
 *   ds:  [{ ngay, noi }]      các buổi lớp trực, gộp từ mọi ảnh đã đọc
 *   moc: { ngay, tieu_doi }   buổi đã biết chắc là của tiểu đội nào, các buổi khác đếm từ đây
 *   den: ngày cuối của tờ lịch mới nhất, để báo khi gửi thiếu ảnh
 */
const CLASS_NAME = "B7C24";              // tên lớp cần tìm
const CLASS_PATTERN = /B7(VB)?C24/;      // chấp nhận cả B7C24 và B7VBC24
const SQUAD_COUNT = 4;                   // số tiểu đội xoay vòng
const MY_SQUAD = 3;                      // tiểu đội cần báo
const SKIP_DAYS = [5, 6];                // bỏ thứ 6, thứ 7 (0 là chủ nhật)
const PLACES = ["Cổng 2", "Nhà 7", "Nhà quốc tế"];
const FIRST_DUTY = { ngay: "2026-12-28", noi: "Nhà 7", tieu_doi: 4 };
const OCR_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js";

const dayOf = (ngay) => new Date(`${ngay}T12:00`);
const isDutyDay = (ngay) => !SKIP_DAYS.includes(dayOf(ngay).getDay());
const dayText = (ngay) => {
  const d = dayOf(ngay);
  const [, m, day] = ngay.split("-");
  return `${d.getDay() ? `Thứ ${d.getDay() + 1}` : "Chủ nhật"}, ${day}/${m}`;
};

function loadOcr() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = OCR_URL;
    s.onload = res;
    s.onerror = () => { s.remove(); rej(new Error("không tải được bộ đọc chữ, hãy kiểm tra mạng")); };
    document.head.append(s);
  });
}

// Vẽ ảnh xoay một góc rồi tách mực khỏi giấy, chịu được chỗ tối và chỗ sáng
function inkOf(bmp, angle) {
  const scale = 2000 / Math.max(bmp.width, bmp.height);
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#999";
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);
  ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;

  const sum = new Float64Array((w + 1) * (h + 1));
  const gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let line = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      gray[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11;
      line += gray[i];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + line;
    }
  }
  const r = 20;
  const ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      ink[y * w + x] = gray[y * w + x] < mean * 0.82 ? 1 : 0;
    }
  }
  return { canvas, ctx, img, px, ink, w, h };
}

// Tìm góc nghiêng: khi xoay đúng, mực dồn vào ít hàng ngang nhất
function findTilt({ ink, w, h }) {
  const points = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 5) if (ink[y * w + x]) points.push(x, y);
  let best = 0, top = 0;
  for (let deg = -8; deg <= 8; deg += 0.25) {
    const t = Math.tan((deg * Math.PI) / 180);
    const rows = new Uint32Array(h * 2);
    for (let i = 0; i < points.length; i += 2) rows[Math.round(points[i + 1] - points[i] * t + h / 2)]++;
    const score = rows.reduce((a, n) => a + n * n, 0);
    if (score > top) { top = score; best = deg; }
  }
  return (-best * Math.PI) / 180;
}

// Xoay thẳng, chuyển sang đen trắng và xóa đường kẻ bảng
async function cleanPhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  let page = inkOf(bmp, 0);
  const angle = findTilt(page);
  if (angle) page = inkOf(bmp, angle);
  const { canvas, ctx, img, px, ink, w, h } = page;

  // Nét liền dài hơn 60 điểm là đường kẻ, chữ không dài tới vậy
  const line = new Uint8Array(w * h);
  const mark = (n, len, at) => {
    for (let a = 0; a < n; a++) {
      let start = 0;
      for (let b = 0; b <= len; b++) {
        if (b < len && ink[at(a, b)]) continue;
        if (b - start > 60) for (let k = start; k < b; k++) line[at(a, k)] = 1;
        start = b + 1;
      }
    }
  };
  mark(h, w, (y, x) => y * w + x);
  mark(w, h, (x, y) => y * w + x);

  for (let i = 0; i < w * h; i++) {
    const near = line[i] || line[i - 1] || line[i + 1] || line[i - w] || line[i + w];
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = ink[i] && !near ? 0 : 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

const noAccent = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const mostCommon = (list) => {
  const count = new Map();
  list.forEach((v) => count.set(v, (count.get(v) || 0) + 1));
  return [...count].sort((a, b) => b[1] - a[1])[0] || [null, 0];
};
const addDays = (ngay, n) => { const d = dayOf(ngay); d.setDate(d.getDate() + n); return localDate(d); };

// Từ các chữ kèm vị trí, tìm những dòng có lớp cần tìm: ngày nào, cột nào
function findClass(words, pattern) {
  const code = (w) => noAccent(w.text).toUpperCase().replace(/[IL|]/g, "1").replace(/[^A-Z0-9]/g, "");
  const heading = words.map((w) => w.text).join(" ").match(/(\d{1,2})\/(\d{1,2})\/(20\d\d)/);
  const near = heading ? new Date(heading[3], heading[2] - 1, heading[1], 12) : new Date();

  // Cột ngày
  let dates = words.flatMap((w) => {
    const m = w.text.match(/^\D?(\d{1,2})\/(\d{1,2})\D?$/);
    if (!m || m[1] < 1 || m[1] > 31 || m[2] < 1 || m[2] > 12) return [];
    // Ảnh không ghi năm ở từng dòng: lấy năm gần với ngày đầu lịch nhất
    const d = [-1, 0, 1].map((k) => new Date(near.getFullYear() + k, m[2] - 1, m[1], 12))
      .sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
    return [{ ...w, ngay: localDate(d) }];
  });
  if (dates.length < 2) return null;
  const colX = median(dates.map((d) => d.x));
  dates = dates.filter((d) => Math.abs(d.x - colX) < 60).sort((a, b) => a.y - b.y);
  if (dates.length < 2) return null;

  // Ảnh chụp nghiêng: cột ngày lệch bao nhiêu thì các dòng cũng nghiêng bấy nhiêu
  const my = dates.reduce((t, d) => t + d.y, 0) / dates.length;
  const mx = dates.reduce((t, d) => t + d.x, 0) / dates.length;
  const tilt = -dates.reduce((t, d) => t + (d.y - my) * (d.x - mx), 0) / dates.reduce((t, d) => t + (d.y - my) ** 2, 0);
  const level = (w) => w.y - tilt * (w.x - colX);

  // Bỏ các dòng đọc trùng (ảnh được đọc hai lượt), đánh số dòng theo khoảng cách
  const pitch = median(dates.slice(1).map((d, i) => d.y - dates[i].y).filter((g) => g > 15));
  if (!pitch) return null;
  let row = 0;
  dates.forEach((d, i) => { if (i) row += Math.round((d.y - dates[i - 1].y) / pitch); d.row = row; });

  // Mỗi dòng là một ngày liên tiếp, nên ngày bị đọc sai được sửa theo các dòng còn lại
  const [first, votes] = mostCommon(dates.map((d) => addDays(d.ngay, -d.row)));
  const steady = votes >= dates.length * 0.6;

  // Hai ô sát nhau có khi bị đọc dính thành một chữ, tách lại
  const cells = words.flatMap((w) => {
    const parts = code(w).match(/B\d[A-Z]*[CK]\d{1,2}/g) || [];
    return parts.map((text, i) => ({ ...w, text, x: w.x + (i - (parts.length - 1) / 2) * (w.w / parts.length) }));
  });
  const gaps = cells.flatMap((a) => cells.map((b) => Math.abs(a.x - b.x))).filter((g) => g > 90);
  const width = Math.min(300, gaps.length ? Math.min(...gaps) : 200); // bề ngang một cột
  const found = new Map();
  const byCode = new Map(); // mỗi tên lớp xuất hiện ở những ngày nào
  const seen = new Map(); // mỗi ngày đọc được những cột nào
  for (const w of cells) {
    // Dò từng cột sang trái tới cột ngày, nên ảnh chụp chéo vẫn đúng dòng
    let cur = w;
    while (cur.x - colX > width * 1.5) {
      const left = cells.filter((c) => c.x < cur.x - width * 0.5 && c.x > cur.x - width * 1.5);
      if (!left.length) break;
      const next = left.reduce((a, b) => (Math.abs(level(b) - level(cur)) < Math.abs(level(a) - level(cur)) ? b : a));
      if (Math.abs(level(next) - level(cur)) > pitch * 0.45) break;
      cur = next;
    }
    const y = level(cur);
    const at = dates.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a));
    const gap = Math.round((y - at.y) / pitch);
    if (gap && !steady) continue;
    const ngay = steady ? addDays(first, at.row + gap) : at.ngay;
    const col = Math.round((w.x - colX) / width);
    byCode.set(w.text, (byCode.get(w.text) || new Set()).add(ngay));
    seen.set(ngay, (seen.get(ngay) || new Set()).add(col));
    if (pattern.test(code(w)) && !found.has(`${ngay}/${col}`)) found.set(`${ngay}/${col}`, { ngay, x: w.x });
  }

  const list = [...found.values()].map((f) => ({
    ngay: f.ngay,
    head: {
      left: Math.max(0, Math.round(f.x - width / 2 + 8)),
      top: Math.max(0, Math.round(dates[0].y + tilt * (f.x - colX) - pitch * (dates[0].row + 2.6))),
      width: Math.round(width - 16),
      height: Math.round(pitch * 2.05)
    }
  }));
  const all = dates.map((d) => (steady ? addDays(first, d.row) : d.ngay)).sort();
  // Ngày có ít ô hơn các ngày khác là ngày còn ô chưa đọc được
  const tu = all[0], den = all.at(-1);
  const [full] = mostCommon([...seen.values()].map((v) => v.size));
  const sot = [];
  for (let d = tu; steady && d <= den; d = addDays(d, 1)) if ((seen.get(d)?.size || 0) < full) sot.push(d);
  // Tên chỉ khác một ký tự và chỉ xuất hiện một ngày: có thể là lớp mình bị đọc nhầm
  for (const [name, days] of byCode) {
    const near = name.length === CLASS_NAME.length && [...name].filter((ch, i) => ch !== CLASS_NAME[i]).length === 1;
    const [d] = days;
    if (near && days.size === 1 && !pattern.test(name) && !sot.includes(d) && !list.some((f) => f.ngay === d)) sot.push(d);
  }
  return { list, tu, den, sot: sot.sort() };
}

async function readRoster(file, pattern = CLASS_PATTERN, onProgress = () => {}) {
  const [canvas] = await Promise.all([cleanPhoto(file), loadOcr()]);
  let pass = 0;
  const worker = await Tesseract.createWorker("vie", 1, {
    logger: (m) => { if (m.status === "recognizing text") onProgress(Math.min(1, (pass + m.progress) / 2)); }
  });
  try {
    const read = async (allow) => {
      await worker.setParameters({ tessedit_pageseg_mode: "6", tessedit_char_whitelist: allow });
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      return (data.blocks || []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines).flatMap((l) => l.words)
        .map(({ text, bbox: b }) => ({ text, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: b.x1 - b.x0 }));
    };
    const words = await read("");
    pass = 1;
    words.push(...await read("0123456789BCKV/"));
    pass = 2;

    // Đọc riêng ô tiêu đề của cột để biết nơi trực
    await worker.setParameters({ tessedit_char_whitelist: "" });
    const result = findClass(words, pattern);
    if (!result) return null;
    const places = new Map();
    const list = [];
    for (const { ngay, head } of result.list) {
      const key = Math.round(head.left / 80);
      if (!places.has(key)) {
        const { data } = await worker.recognize(canvas, { rectangle: head });
        places.set(key, placeName(data.text));
      }
      list.push({ ngay, noi: places.get(key) });
    }
    return { ...result, list: list.sort((a, b) => a.ngay.localeCompare(b.ngay)) };
  } finally {
    await worker.terminate();
  }
}

// Bỏ vết bẩn (chữ cái đứng một mình), rồi so với các nơi trực đã biết
function placeName(text) {
  const words = text.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((t) => t.length > 1 || /\d/.test(t));
  const plain = (t) => noAccent(t).toLowerCase().replace(/\s/g, "");
  return PLACES.find((p) => plain(p) === plain(words.join(""))) || words.join(" ");
}

// --- Lịch trực của lớp và lượt của từng tiểu đội ---
let duty = null;   // bản ghi "lich_lop" đang hiển thị
let review = null; // phần đang xem lại: { tu, den } của ảnh, hoặc {} khi sửa tay

async function loadDuty() {
  const saved = (await getAll("meta")).find((m) => m.id === "lich_lop");
  if (saved?.ds && saved.moc) return saved;
  const { ngay, noi, tieu_doi } = FIRST_DUTY;
  return { id: "lich_lop", ds: [{ ngay, noi }], moc: { ngay, tieu_doi }, den: ngay };
}

// Bỏ thứ 6, thứ 7 rồi đếm lượt 1, 2, 3, 4 tính từ buổi mốc
function squadTurns({ ds, moc }) {
  const list = ds.filter((d) => isDutyDay(d.ngay)).sort((a, b) => a.ngay.localeCompare(b.ngay));
  const base = list.filter((d) => d.ngay < moc.ngay).length;
  return list.map((d, i) => ({ ...d, tieu_doi: ((((moc.tieu_doi - 1 + i - base) % SQUAD_COUNT) + SQUAD_COUNT) % SQUAD_COUNT) + 1 }));
}

const dutyDate = (ngay) => `${dayText(ngay)}/${ngay.slice(0, 4)}`;

function dutyNews(turns) {
  const today = localDate(new Date());
  const mine = turns.filter((t) => t.tieu_doi === MY_SQUAD && t.ngay >= today);
  if (mine.length) {
    const days = Math.round((dayOf(mine[0].ngay) - dayOf(today)) / 86400000);
    return {
      on: true,
      title: `${dutyDate(mine[0].ngay)} tại ${mine[0].noi}`,
      text: `Tiểu đội ${MY_SQUAD} trực ${days === 0 ? "hôm nay" : days === 1 ? "ngày mai" : `sau ${days} ngày nữa`}.`
        + (mine.length > 1 ? ` Buổi sau nữa: ${mine.slice(1).map((t) => `${dutyDate(t.ngay)} tại ${t.noi}`).join("; ")}.` : "")
    };
  }
  const last = turns.at(-1);
  const wait = last ? ((MY_SQUAD - last.tieu_doi - 1 + SQUAD_COUNT) % SQUAD_COUNT) + 1 : 0;
  return {
    on: false,
    title: `Chưa đến lịch trực của tiểu đội ${MY_SQUAD}`,
    text: last
      ? `Buổi cuối đã có lịch là ${dayText(last.ngay)}, tiểu đội ${last.tieu_doi}. ${wait === 1 ? "Buổi kế tiếp là tới lượt" : `Tới lượt ở buổi thứ ${wait} sau đó`}. Có lịch mới thì gửi ảnh tiếp theo.`
      : "Chọn ảnh lịch trực để bắt đầu."
  };
}

async function renderDuty() {
  duty = await loadDuty();
  const turns = squadTurns(duty);
  const news = dutyNews(turns);
  const today = localDate(new Date());
  $("duty-news").classList.toggle("on", news.on);
  $("duty-title").textContent = news.title;
  $("duty-text").textContent = news.text;
  $("duty-list").innerHTML = turns.slice(-8).map((t, i) => `
    <li class="guard-row ${t.tieu_doi === MY_SQUAD ? "mine" : ""} ${t.ngay < today ? "past" : ""}" style="--i:${i}">
      <span class="guard-time">${escapeHtml(dayText(t.ngay))}</span>
      <span class="card-body">${escapeHtml(t.noi)}</span>
      <strong>Tiểu đội ${t.tieu_doi}</strong>
    </li>`).join("");

  // Chỉnh lượt nếu các tiểu đội đổi buổi cho nhau
  const at = turns.find((t) => t.ngay >= today) || turns.at(-1);
  $("duty-fix").hidden = !at;
  if (at) {
    $("duty-fix-label").textContent = `Buổi ${dayText(at.ngay)} là của`;
    $("duty-squad").dataset.ngay = at.ngay;
    $("duty-squad").innerHTML = Array.from({ length: SQUAD_COUNT }, (_, i) =>
      `<option value="${i + 1}" ${i + 1 === at.tieu_doi ? "selected" : ""}>Tiểu đội ${i + 1}</option>`).join("");
  }
}

const saveDuty = (next) => saveTogether(["meta"], (tx) => tx.objectStore("meta").put(next));

$("duty-squad").addEventListener("change", async (e) => {
  await saveDuty({ ...duty, moc: { ngay: e.target.dataset.ngay, tieu_doi: Number(e.target.value) } });
  await renderDuty();
  toast("Đã đổi lượt, các buổi khác được tính lại.");
});

function addDutyRow(d = { ngay: "", noi: "" }) {
  $("duty-rows").insertAdjacentHTML("beforeend", `
    <div class="setup-row">
      <input type="date" value="${escapeHtml(d.ngay)}" aria-label="Ngày trực" required />
      <input value="${escapeHtml(d.noi)}" list="places" placeholder="Nơi trực" aria-label="Nơi trực" required />
      <button type="button" class="icon-btn danger" data-drop aria-label="Xóa buổi này">${ICONS.trash}</button>
      <small class="meta"></small>
    </div>`);
  dutyRowNote($("duty-rows").lastElementChild);
}
function dutyRowNote(row) {
  const ngay = row.querySelector("input").value;
  row.querySelector("small").textContent = !ngay ? "" : dayText(ngay) + (isDutyDay(ngay) ? "" : " (không tính lượt)");
}

function openReview(list, note, range = {}) {
  review = range;
  $("duty-rows").innerHTML = "";
  list.forEach(addDutyRow);
  $("duty-note").textContent = note;
  $("duty-review").hidden = false;
}
function closeReview() {
  review = null;
  $("duty-review").hidden = true;
  URL.revokeObjectURL($("duty-photo").src);
  $("duty-photo").removeAttribute("src");
  $("duty-photo-box").hidden = true;
}

$("places").innerHTML = PLACES.map((p) => `<option>${escapeHtml(p)}</option>`).join("");
$("duty-add").addEventListener("click", () => addDutyRow());
$("duty-cancel").addEventListener("click", closeReview);
$("duty-edit").addEventListener("click", () => {
  closeReview();
  openReview([...duty.ds].sort((a, b) => a.ngay.localeCompare(b.ngay)), "Sửa các buổi đã lưu.");
});
$("duty-rows").addEventListener("input", (e) => dutyRowNote(e.target.closest(".setup-row")));
$("duty-rows").addEventListener("click", (e) => {
  if (e.target.closest("[data-drop]")) e.target.closest(".setup-row").remove();
});

$("duty-file").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file || $("duty-file").disabled) return;
  const status = (text) => { $("duty-status").textContent = text; };
  closeReview();
  $("duty-file").disabled = true;
  status("Đang chuẩn bị ảnh...");
  try {
    const found = await readRoster(file, CLASS_PATTERN, (p) => status(`Đang đọc ảnh ${Math.round(p * 100)}%`));
    if (!found) {
      status("Không đọc được bảng lịch. Chụp lại cho thẳng, đủ sáng, thấy rõ cả bảng rồi thử lại.");
      return;
    }
    status("");
    const span = `${dayText(found.tu)} đến ${dayText(found.den)}`;
    let note = found.list.length
      ? `Lịch từ ${span}, thấy ${found.list.length} buổi của ${CLASS_NAME}. So lại với ảnh rồi bấm Lưu.`
      : `Lịch từ ${span}, không thấy ${CLASS_NAME}. Nếu trong ảnh có, bấm “Thêm buổi” để nhập tay.`;
    if (found.sot?.length) note += ` Có ô đọc chưa chắc ở ${found.sot.map(dayText).join("; ")}, xem ảnh và thêm buổi nếu là ${CLASS_NAME}.`;
    if (found.tu > addDays(duty.den, 1)) {
      note += ` Còn thiếu lịch từ ${dayText(addDays(duty.den, 1))} đến ${dayText(addDays(found.tu, -1))}, nên lượt có thể bị lệch.`;
    }
    openReview(found.list, note, { tu: found.tu, den: found.den });
    $("duty-photo").src = URL.createObjectURL(file);
    $("duty-photo-box").hidden = false;
  } catch (err) {
    status(`Chưa đọc được ảnh: ${err.message || err}`);
  } finally {
    $("duty-file").disabled = false;
  }
});

$("duty-review").addEventListener("submit", async (e) => {
  e.preventDefault();
  const rows = [...$("duty-rows").children].map((row) => {
    const [ngay, noi] = [...row.querySelectorAll("input")].map((x) => x.value.trim());
    return { ngay, noi };
  });
  // Ngày nằm trong tờ lịch mới thì thay bằng bản mới, nên ngày trùng giữa hai ảnh chỉ tính một lần
  const { tu, den } = review;
  const kept = tu ? duty.ds.filter((d) => (d.ngay < tu || d.ngay > den) && !rows.some((r) => r.ngay === d.ngay)) : [];
  const ds = [...new Map([...kept, ...rows].map((d) => [`${d.ngay}/${d.noi}`, d])).values()];
  const next = { ...duty, ds, den: den && den > duty.den ? den : duty.den };
  // Nếu buổi mốc bị xóa thì lấy một buổi cũ còn lại làm mốc để không mất lượt
  if (!ds.some((d) => d.ngay === duty.moc.ngay)) {
    const other = squadTurns(duty).find((t) => ds.some((d) => d.ngay === t.ngay));
    if (other) next.moc = { ngay: other.ngay, tieu_doi: other.tieu_doi };
  }
  try {
    await saveDuty(next);
    closeReview();
    await renderDuty();
    const news = dutyNews(squadTurns(next));
    toast(news.on ? `Tiểu đội ${MY_SQUAD} trực ${news.title}.` : `${news.title}.`);
  } catch (err) {
    toast(`Chưa lưu được: ${err.message}`, "error");
  }
});

async function refreshAll() {
  await seedGuard();
  await Promise.all([renderMembers(), renderTasks(), renderAssignments(), renderGuard(), renderDuty()]);
}



(async function init() {
  db = await openDB();
  await seedIfEmpty();
  await refreshAll();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
})();