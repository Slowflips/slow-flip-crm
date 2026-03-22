// ─── Supabase Client ─────────────────────────────────────
const SUPABASE_URL = 'https://ysmwnmhfbaazlujyatdw.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlzbXdubWhmYmFhemx1anlhdGR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwNTY3NjEsImV4cCI6MjA4OTYzMjc2MX0.vUC__tqFT2gojJo_EQyZKVI3vMqbjPeZwxSKxh1HgMY';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ─── State ───────────────────────────────────────────────
let currentPropertyId = null;
let currentPropertyData = null; // full property + related data for detail view
let dashboardProperties = []; // properties list for dashboard

// ─── ID Generation ───────────────────────────────────────
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ─── Date Helpers ────────────────────────────────────────
function todayMDY() {
  const d = new Date();
  return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear();
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dateStr)) return dateStr;
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const parts = dateStr.split('T')[0].split('-');
    return parseInt(parts[1]) + '/' + parseInt(parts[2]) + '/' + parts[0];
  }
  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear();
  }
  return dateStr;
}

function parseMDY(str) {
  if (!str) return null;
  const m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return new Date(parseInt(m[3]), parseInt(m[1]) - 1, parseInt(m[2]));
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

// ─── Utilities ───────────────────────────────────────────
function esc(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatCurrency(val) {
  const num = parseFloat(val);
  if (isNaN(num)) return '—';
  return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function showLoading(containerId) {
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = '<div class="loading-overlay">Loading…</div>';
}

// ─── Alert / Confirm ─────────────────────────────────────
function showAlert(message) {
  const overlay = document.createElement('div');
  overlay.className = 'confirm-overlay';
  overlay.innerHTML = `
    <div class="confirm-box">
      <p>${message}</p>
      <div class="confirm-actions">
        <button class="btn btn-primary" id="alert-ok">OK</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('#alert-ok').onclick = () => overlay.remove();
}

function showConfirm(message, onConfirm) {
  const overlay = document.createElement('div');
  overlay.className = 'confirm-overlay';
  overlay.innerHTML = `
    <div class="confirm-box">
      <p>${message}</p>
      <div class="confirm-actions">
        <button class="btn btn-ghost" id="confirm-cancel">Cancel</button>
        <button class="btn btn-danger" id="confirm-ok">Delete</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('#confirm-cancel').onclick = () => overlay.remove();
  overlay.querySelector('#confirm-ok').onclick = () => {
    overlay.remove();
    onConfirm();
  };
}

// ─── Error Handler ───────────────────────────────────────
function handleError(error, context) {
  console.error(`[${context}]`, error);
  showAlert(`Something went wrong: ${error.message || error}`);
}

// ─── Auth ────────────────────────────────────────────────
async function handleLogin(event) {
  event.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errorEl = document.getElementById('login-error');
  const btn = document.getElementById('login-submit-btn');

  errorEl.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Signing in…';

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  console.log('Sign-in response:', { data, error });

  btn.disabled = false;
  btn.textContent = 'Sign In';

  if (error) {
    console.error('Sign-in error:', error);
    errorEl.textContent = error.message;
    errorEl.style.display = 'block';
    return;
  }
  // Auth state change listener will handle the rest
}

async function handleLogout() {
  await supabase.auth.signOut();
  showPage('login-page');
}

// ─── Navigation ──────────────────────────────────────────
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
  window.scrollTo(0, 0);
}

async function goBack() {
  currentPropertyId = null;
  currentPropertyData = null;
  showPage('dashboard-page');
  await renderDashboard();
}

// ─── Dashboard ───────────────────────────────────────────
async function renderDashboard() {
  const grid = document.getElementById('property-grid');
  const empty = document.getElementById('empty-state');
  const searchInput = document.getElementById('search-input');
  const query = searchInput ? searchInput.value.toLowerCase().trim() : '';

  // Fetch properties
  const { data: properties, error } = await supabase
    .from('properties')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    handleError(error, 'renderDashboard');
    return;
  }

  dashboardProperties = properties || [];

  let props = dashboardProperties;
  if (query) {
    props = props.filter(p => {
      const haystack = [
        p.address,
        p.lot_size,
        p.purchase_price ? String(p.purchase_price) : '',
        p.date_purchased || '',
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
  }

  if (props.length === 0) {
    grid.innerHTML = '';
    empty.style.display = 'block';
    empty.innerHTML = query
      ? '<p>No properties match your search.</p>'
      : '<p>No properties yet. Click <strong>+ Add Property</strong> to get started.</p>';
    return;
  }

  empty.style.display = 'none';
  grid.innerHTML = props.map(p => {
    const thumbHtml = p.thumbnail_url
      ? `<img class="tile-thumb" src="${p.thumbnail_url}" alt="Property">`
      : `<div class="tile-thumb-placeholder">🏠</div>`;

    const price = p.purchase_price ? formatCurrency(p.purchase_price) : '—';
    const datePurchased = p.date_purchased ? formatDate(p.date_purchased) : '—';
    const details = [];
    if (p.beds != null && p.beds !== '') details.push(`${p.beds} bd`);
    if (p.baths != null && p.baths !== '') details.push(`${p.baths} ba`);
    if (p.sqft) details.push(`${Number(p.sqft).toLocaleString()} sqft`);
    if (p.lot_size) details.push(p.lot_size);

    const paidBadge = p.paid_off
      ? '<span class="badge badge-yes">YES</span>'
      : '<span class="badge badge-no">NO</span>';

    return `
      <div class="property-tile" onclick="openProperty('${p.id}')">
        <button class="tile-edit-btn" onclick="event.stopPropagation(); editPropertyFromTile('${p.id}')" title="Edit Property">✏️</button>
        ${thumbHtml}
        <div class="tile-body">
          <div class="tile-address">${esc(p.address)}</div>
          <div class="tile-meta">
            ${details.length ? details.map(d => `<span>${esc(d)}</span>`).join('') : ''}
            ${p.date_purchased ? `<span>${datePurchased}</span>` : ''}
          </div>
          <div class="tile-footer">
            <span class="tile-price">${price}</span>
            <span>Paid Off: ${paidBadge}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function editPropertyFromTile(id) {
  const prop = dashboardProperties.find(p => p.id === id);
  if (!prop) return;
  openEditPropertyModal(prop);
}

// ─── Open Property Detail ────────────────────────────────
async function openProperty(id) {
  currentPropertyId = id;
  showPage('detail-page');

  // Show loading in all tabs
  showLoading('tab-property-info');
  showLoading('tab-tenant');
  showLoading('tab-lender');
  showLoading('tab-documents');

  // Reset to first tab
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(t => t.classList.remove('active'));
  document.querySelector('.tab[data-tab="property-info"]').classList.add('active');
  document.getElementById('tab-property-info').classList.add('active');

  // Fetch property + all related data in parallel
  const [propResult, tenantsResult, notesResult, expensesResult, photosResult, docsResult] = await Promise.all([
    supabase.from('properties').select('*').eq('id', id).single(),
    supabase.from('tenants').select('*').eq('property_id', id).order('created_at', { ascending: true }),
    supabase.from('notes').select('*').eq('property_id', id).order('created_at', { ascending: false }),
    supabase.from('expenses').select('*').eq('property_id', id).order('created_at', { ascending: true }),
    supabase.from('photos').select('*').eq('property_id', id).order('created_at', { ascending: true }),
    supabase.from('documents').select('*').eq('property_id', id).order('created_at', { ascending: true }),
  ]);

  if (propResult.error) {
    handleError(propResult.error, 'openProperty');
    goBack();
    return;
  }

  const prop = propResult.data;
  const tenants = tenantsResult.data || [];

  // For each tenant, fetch payments and ledger entries
  const tenantIds = tenants.map(t => t.id);
  let payments = [];
  let ledgerEntries = [];
  if (tenantIds.length > 0) {
    const [paymentsResult, ledgerResult] = await Promise.all([
      supabase.from('payments').select('*').in('tenant_id', tenantIds),
      supabase.from('ledger_entries').select('*').in('tenant_id', tenantIds),
    ]);
    payments = paymentsResult.data || [];
    ledgerEntries = ledgerResult.data || [];
  }

  // Attach payments and ledger to tenants
  tenants.forEach(t => {
    t._payments = payments.filter(p => p.tenant_id === t.id);
    t._ledger = ledgerEntries.filter(l => l.tenant_id === t.id);
  });

  currentPropertyData = {
    ...prop,
    tenants,
    notes: notesResult.data || [],
    expenses: expensesResult.data || [],
    photos: photosResult.data || [],
    documents: docsResult.data || [],
  };

  document.getElementById('detail-address').textContent = prop.address;

  renderPropertyInfoTab();
  renderTenantTab();
  renderLenderTab();
  renderDocumentsTab();
}

// ─── Tabs ────────────────────────────────────────────────
function switchTab(btn) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
}

// ─── Property Info Tab ───────────────────────────────────
function renderPropertyInfoTab() {
  const prop = currentPropertyData;
  if (!prop) return;

  const photos = prop.photos || [];
  const galleryPreviewHtml = photos.length > 0
    ? `<div class="gallery-preview" onclick="openGalleryViewer(0)">
        <img src="${photos[0].url}" alt="Photo 1">
        <div class="gallery-preview-count">${photos.length} photo${photos.length > 1 ? 's' : ''} — click to view</div>
      </div>`
    : '';

  const expenses = prop.expenses || [];
  const expenseRows = expenses.map(ex => `
    <div class="list-row">
      <div class="list-row-info">
        <div class="row-primary">${esc(ex.name)} — ${formatCurrency(ex.amount)}</div>
        <div class="row-secondary">${ex.date ? formatDate(ex.date) : ''}</div>
      </div>
      <div class="list-row-actions">
        <button class="btn btn-ghost btn-sm" onclick="editExpense('${ex.id}')">Edit</button>
        <button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteExpense('${ex.id}')">Delete</button>
      </div>
    </div>
  `).join('');

  const expenseTotal = expenses.reduce((sum, ex) => sum + (parseFloat(ex.amount) || 0), 0);

  const notes = prop.notes || [];
  const notesHtml = notes.map(n => `
    <div class="note-card">
      <div class="note-card-header">
        <span class="note-card-date">${formatDate(n.date)}</span>
        <button class="note-card-delete" onclick="deleteNote('${n.id}')" title="Delete note">✕</button>
      </div>
      <div class="note-card-text">${esc(n.text)}</div>
    </div>
  `).join('');

  document.getElementById('tab-property-info').innerHTML = `
    <div class="section">
      <div class="section-title">Description</div>
      <textarea class="inline-input" rows="3" placeholder="Property description..."
        onchange="updatePropertyField('description', this.value)">${esc(prop.description || '')}</textarea>
    </div>

    <div class="section">
      <div class="section-title">Insurance</div>
      <div class="form-row">
        <div class="form-group">
          <label>Carrier Name</label>
          <input class="inline-input" type="text" placeholder="e.g. State Farm"
            value="${esc(prop.insurance_carrier || '')}"
            onchange="updatePropertyField('insurance_carrier', this.value)">
        </div>
        <div class="form-group">
          <label>Annual Price</label>
          <input class="inline-input" type="number" step="0.01" placeholder="1200"
            value="${prop.insurance_price || ''}"
            onchange="updatePropertyField('insurance_price', parseFloat(this.value) || null)">
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Photo Gallery</div>
      <button class="btn btn-secondary btn-sm" onclick="triggerGalleryUpload()">+ Add Photos</button>
      ${galleryPreviewHtml || '<p style="color:var(--text-muted); font-size:0.85rem; margin-top:8px;">No photos yet.</p>'}
    </div>

    <div class="section">
      <div class="section-title">Ongoing Expenses</div>
      <div class="expense-total-always">Total Expenses: ${formatCurrency(expenseTotal)}</div>
      ${expenses.length > 0 ? `
        <div class="collapsible-header" onclick="toggleCollapsible(this)">
          <span class="arrow">▶</span> View Expenses (${expenses.length})
        </div>
        <div class="collapsible-body">
          ${expenseRows}
        </div>
      ` : '<p style="color:var(--text-muted); font-size:0.85rem;">No expenses yet.</p>'}
      <div style="margin-top:12px;">
        <button class="btn btn-secondary btn-sm" onclick="addExpense()">+ Add Expense</button>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Notes</div>
      <div class="note-input-area">
        <textarea id="new-note-text" rows="2" placeholder="Write a note..."></textarea>
        <button class="btn btn-primary" onclick="addNote()" style="align-self:flex-end;">Done</button>
      </div>
      ${notesHtml || '<p style="color:var(--text-muted); font-size:0.85rem;">No notes yet.</p>'}
    </div>
  `;
}

async function updatePropertyField(field, value) {
  const { error } = await supabase
    .from('properties')
    .update({ [field]: value })
    .eq('id', currentPropertyId);

  if (error) {
    handleError(error, 'updatePropertyField');
    return;
  }
  if (currentPropertyData) currentPropertyData[field] = value;
}

async function addNote() {
  const textarea = document.getElementById('new-note-text');
  const text = textarea.value.trim();
  if (!text) return;

  const noteData = {
    property_id: currentPropertyId,
    text,
    date: todayMDY(),
  };

  const { data: newNote, error } = await supabase
    .from('notes')
    .insert(noteData)
    .select()
    .single();

  if (error) {
    handleError(error, 'addNote');
    return;
  }

  currentPropertyData.notes.unshift(newNote);
  renderPropertyInfoTab();
}

async function deleteNote(noteId) {
  const { error } = await supabase.from('notes').delete().eq('id', noteId);
  if (error) {
    handleError(error, 'deleteNote');
    return;
  }
  currentPropertyData.notes = currentPropertyData.notes.filter(n => n.id !== noteId);
  renderPropertyInfoTab();
}

// ─── Image Compression ──────────────────────────────────
function compressImage(file, maxWidth, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      let w = img.width, h = img.height;
      if (w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas toBlob failed'));
      }, 'image/jpeg', quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };
    img.src = url;
  });
}

function compressForThumbnail(file) {
  return compressImage(file, 600, 0.6);
}

// ─── Photo Gallery ───────────────────────────────────────
async function handleGalleryUpload(event) {
  const files = Array.from(event.target.files);
  const prop = currentPropertyData;
  if (!prop || !files.length) return;

  const imageFiles = files.filter(f => f.type.startsWith('image/'));
  if (imageFiles.length === 0) {
    showAlert('Please select image files (JPEG, PNG, etc.) for the photo gallery.');
    event.target.value = '';
    return;
  }

  for (const file of imageFiles) {
    try {
      const compressed = await compressImage(file, 1200, 0.7);
      const photoId = genId();
      const storagePath = `${currentPropertyId}/${photoId}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from('photos')
        .upload(storagePath, compressed, { contentType: 'image/jpeg' });

      if (uploadError) {
        handleError(uploadError, 'uploadPhoto');
        continue;
      }

      const { data: urlData } = supabase.storage.from('photos').getPublicUrl(storagePath);
      const publicUrl = urlData.publicUrl;

      const { data: photoRow, error: insertError } = await supabase
        .from('photos')
        .insert({
          property_id: currentPropertyId,
          storage_path: storagePath,
          url: publicUrl,
        })
        .select()
        .single();

      if (insertError) {
        handleError(insertError, 'insertPhotoRecord');
        continue;
      }

      prop.photos.push(photoRow);
    } catch (err) {
      showAlert('Failed to process image: ' + file.name);
    }
  }

  renderPropertyInfoTab();
  event.target.value = '';
}

async function deletePhoto(photoId) {
  const photo = currentPropertyData.photos.find(p => p.id === photoId);
  if (!photo) return;

  // Delete from storage
  if (photo.storage_path) {
    await supabase.storage.from('photos').remove([photo.storage_path]);
  }

  // Delete from DB
  const { error } = await supabase.from('photos').delete().eq('id', photoId);
  if (error) {
    handleError(error, 'deletePhoto');
    return;
  }

  currentPropertyData.photos = currentPropertyData.photos.filter(p => p.id !== photoId);
}

function openLightbox(src) {
  document.getElementById('lightbox-img').src = src;
  document.getElementById('lightbox').style.display = 'flex';
}

function closeLightbox() {
  document.getElementById('lightbox').style.display = 'none';
}

// ─── Gallery Viewer ──────────────────────────────────────
let galleryViewerIndex = 0;

function openGalleryViewer(startIndex) {
  const photos = currentPropertyData ? currentPropertyData.photos : [];
  if (!photos.length) return;
  galleryViewerIndex = startIndex || 0;
  renderGalleryViewer();
  document.getElementById('gallery-viewer').style.display = 'flex';
}

function closeGalleryViewer(e) {
  if (e && e.target !== e.currentTarget) return;
  document.getElementById('gallery-viewer').style.display = 'none';
}

function galleryPrev() {
  const photos = currentPropertyData ? currentPropertyData.photos : [];
  if (!photos.length) return;
  galleryViewerIndex = (galleryViewerIndex - 1 + photos.length) % photos.length;
  renderGalleryViewer();
}

function galleryNext() {
  const photos = currentPropertyData ? currentPropertyData.photos : [];
  if (!photos.length) return;
  galleryViewerIndex = (galleryViewerIndex + 1) % photos.length;
  renderGalleryViewer();
}

function renderGalleryViewer() {
  const photos = currentPropertyData ? currentPropertyData.photos : [];
  if (!photos.length) return;
  const viewer = document.getElementById('gallery-viewer');
  viewer.innerHTML = `
    <div class="gallery-viewer-inner" onclick="event.stopPropagation()">
      <button class="gallery-viewer-close" onclick="document.getElementById('gallery-viewer').style.display='none'">✕</button>
      <div class="gallery-viewer-main">
        ${photos.length > 1 ? '<button class="gallery-viewer-arrow gallery-viewer-prev" onclick="galleryPrev()">‹</button>' : ''}
        <img src="${photos[galleryViewerIndex].url}" alt="Photo ${galleryViewerIndex + 1}">
        ${photos.length > 1 ? '<button class="gallery-viewer-arrow gallery-viewer-next" onclick="galleryNext()">›</button>' : ''}
      </div>
      <div class="gallery-viewer-counter">${galleryViewerIndex + 1} / ${photos.length}</div>
      <div class="gallery-viewer-thumbs">
        ${photos.map((ph, i) => `
          <div class="gallery-viewer-thumb ${i === galleryViewerIndex ? 'active' : ''}" onclick="galleryViewerIndex=${i}; renderGalleryViewer();">
            <img src="${ph.url}" alt="Thumb ${i + 1}">
            <button class="gallery-thumb-delete" onclick="event.stopPropagation(); deletePhotoFromViewer('${ph.id}')">✕</button>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

async function deletePhotoFromViewer(photoId) {
  await deletePhoto(photoId);
  const photos = currentPropertyData.photos;
  if (photos.length === 0) {
    document.getElementById('gallery-viewer').style.display = 'none';
    renderPropertyInfoTab();
    return;
  }
  if (galleryViewerIndex >= photos.length) galleryViewerIndex = photos.length - 1;
  renderGalleryViewer();
  renderPropertyInfoTab();
}

// ─── Expenses ────────────────────────────────────────────
async function addExpense() {
  const name = prompt('Expense name:');
  if (!name) return;
  const amount = parseFloat(prompt('Amount:') || '0');
  const date = prompt('Date (M/D/YYYY):', todayMDY()) || '';

  const { data: newExpense, error } = await supabase
    .from('expenses')
    .insert({
      property_id: currentPropertyId,
      name,
      amount,
      date,
    })
    .select()
    .single();

  if (error) {
    handleError(error, 'addExpense');
    return;
  }

  currentPropertyData.expenses.push(newExpense);
  renderPropertyInfoTab();
}

async function editExpense(expenseId) {
  const ex = currentPropertyData.expenses.find(e => e.id === expenseId);
  if (!ex) return;

  const name = prompt('Expense name:', ex.name);
  if (name === null) return;
  const amount = parseFloat(prompt('Amount:', ex.amount) || '0');
  const date = prompt('Date (M/D/YYYY):', formatDate(ex.date)) || '';

  const { error } = await supabase
    .from('expenses')
    .update({ name, amount, date })
    .eq('id', expenseId);

  if (error) {
    handleError(error, 'editExpense');
    return;
  }

  ex.name = name;
  ex.amount = amount;
  ex.date = date;
  renderPropertyInfoTab();
}

async function deleteExpense(expenseId) {
  const { error } = await supabase.from('expenses').delete().eq('id', expenseId);
  if (error) {
    handleError(error, 'deleteExpense');
    return;
  }
  currentPropertyData.expenses = currentPropertyData.expenses.filter(e => e.id !== expenseId);
  renderPropertyInfoTab();
}

// ─── Tenant Tab ──────────────────────────────────────────
function renderTenantTab() {
  const prop = currentPropertyData;
  if (!prop) return;
  const tenants = prop.tenants || [];

  const current = tenants.find(t => t.status === 'current');
  const past = tenants.filter(t => t.status !== 'current');

  let currentHtml = '';
  if (current) {
    currentHtml = `
      <div class="section-title">Current Tenant</div>
      ${renderTenantCard(current)}
    `;
  } else {
    currentHtml = '<p style="color:var(--text-muted); font-size:0.9rem; margin-bottom:16px;">No current tenant.</p>';
  }

  let pastHtml = '';
  if (past.length) {
    const pastCards = past.map(t => renderTenantCard(t)).join('');
    pastHtml = `
      <div class="collapsible-header" onclick="toggleCollapsible(this)">
        <span class="arrow">▶</span> Past Tenants (${past.length})
      </div>
      <div class="collapsible-body">${pastCards}</div>
    `;
  }

  document.getElementById('tab-tenant').innerHTML = `
    <div style="margin-bottom:16px;">
      <button class="btn btn-primary btn-sm" onclick="openTenantModal()">+ Add Tenant</button>
    </div>
    ${currentHtml}
    ${pastHtml}
  `;
}

function generatePaymentMonths(tenant) {
  if (!tenant.first_payment || !tenant.monthly_total) return [];
  const startDate = parseMDY(tenant.first_payment);
  if (!startDate) return [];

  const now = new Date();
  let endDate = new Date(now.getFullYear(), now.getMonth(), 1);
  if (tenant.loan_end_date) {
    const moDate = parseMDY(tenant.loan_end_date);
    if (moDate && moDate < endDate) {
      endDate = new Date(moDate.getFullYear(), moDate.getMonth(), 1);
    }
  }

  const months = [];
  const d = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  while (d <= endDate) {
    const key = (d.getMonth() + 1) + '/' + d.getFullYear();
    months.push(key);
    d.setMonth(d.getMonth() + 1);
  }
  return months;
}

function renderTenantCard(t) {
  const statusClass = `badge badge-${t.status}`;
  const statusLabel = t.status === 'moved_out' ? 'Moved Out' : t.status.charAt(0).toUpperCase() + t.status.slice(1);

  const payments = t._payments || [];
  const expectedMonths = generatePaymentMonths(t);
  const paymentMap = {};
  payments.forEach(p => { paymentMap[p.month] = p; });

  let paymentHtml = '';
  if (expectedMonths.length > 0) {
    const items = expectedMonths.map(month => {
      const existing = paymentMap[month];
      const paid = existing ? existing.paid : false;
      const paidDate = existing ? existing.paid_date : '';
      const paidClass = paid ? 'paid' : '';
      return `
        <div class="payment-item ${paidClass}" onclick="togglePayment('${t.id}', '${month}', this)">
          <input type="checkbox" class="payment-checkbox" ${paid ? 'checked' : ''} onclick="event.stopPropagation(); togglePayment('${t.id}', '${month}', this.parentElement)">
          <div class="payment-label">
            <div class="payment-month">${month}</div>
            <div class="payment-amount">${formatCurrency(t.monthly_total)}</div>
            ${paid && paidDate ? `<div class="payment-paid-date">Paid ${formatDate(paidDate)}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');

    paymentHtml = `
      <div class="payment-tracker">
        <div class="payment-tracker-title">Monthly Payments</div>
        <div class="payment-grid">${items}</div>
      </div>
    `;
  }

  // Ledger
  const ledgerEntries = t._ledger || [];
  let ledgerHtml = '';
  if (expectedMonths.length > 0 || ledgerEntries.length > 0) {
    let tableRows = '';
    let yearlyTotals = {};

    const sortedEntries = [...ledgerEntries].sort((a, b) => {
      const da = parseMDY(a.date_received);
      const db = parseMDY(b.date_received);
      if (da && db) return da - db;
      return 0;
    });

    sortedEntries.forEach(entry => {
      const d = parseMDY(entry.date_received);
      const year = d ? d.getFullYear() : 'Unknown';
      if (!yearlyTotals[year]) yearlyTotals[year] = { amount: 0, pi: 0, insurance: 0, tax: 0 };
      yearlyTotals[year].amount += parseFloat(entry.amount) || 0;
      yearlyTotals[year].pi += parseFloat(entry.pi) || 0;
      yearlyTotals[year].insurance += parseFloat(entry.insurance) || 0;
      yearlyTotals[year].tax += parseFloat(entry.tax) || 0;

      tableRows += `
        <tr>
          <td>${formatDate(entry.date_received)}</td>
          <td>${formatCurrency(entry.amount)}</td>
          <td>${entry.pi ? formatCurrency(entry.pi) : '—'}</td>
          <td>${entry.insurance ? formatCurrency(entry.insurance) : '—'}</td>
          <td>${entry.tax ? formatCurrency(entry.tax) : '—'}</td>
          <td>${esc(entry.method || '—')}</td>
          <td>
            <button class="btn btn-ghost btn-sm" onclick="editLedgerEntry('${t.id}', '${entry.id}')">Edit</button>
            <button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteLedgerEntry('${t.id}', '${entry.id}')">✕</button>
          </td>
        </tr>
      `;
    });

    Object.keys(yearlyTotals).sort().forEach(year => {
      const yt = yearlyTotals[year];
      tableRows += `
        <tr class="yearly-total">
          <td>${year} Total</td>
          <td>${formatCurrency(yt.amount)}</td>
          <td>${formatCurrency(yt.pi)}</td>
          <td>${formatCurrency(yt.insurance)}</td>
          <td>${formatCurrency(yt.tax)}</td>
          <td></td>
          <td></td>
        </tr>
      `;
    });

    ledgerHtml = `
      <div class="ledger-section">
        <div class="collapsible-header" onclick="toggleCollapsible(this)">
          <span class="arrow">▶</span> Payment Ledger (${ledgerEntries.length} entries)
        </div>
        <div class="collapsible-body">
          <div class="ledger-actions">
            <button class="btn btn-secondary btn-sm" onclick="openLedgerModal('${t.id}')">+ Add Entry</button>
            <button class="btn btn-secondary btn-sm" onclick="exportLedgerCSV('${t.id}')">Export CSV</button>
          </div>
          ${sortedEntries.length > 0 ? `
            <div class="ledger-table-wrapper">
              <table class="ledger-table">
                <thead>
                  <tr>
                    <th>Date Received</th>
                    <th>Total</th>
                    <th>P&I</th>
                    <th>Insurance</th>
                    <th>Property Tax</th>
                    <th>Method</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>${tableRows}</tbody>
              </table>
            </div>
          ` : '<p style="color:var(--text-muted); font-size:0.85rem;">No ledger entries yet.</p>'}
        </div>
      </div>
    `;
  }

  return `
    <div class="tenant-card">
      <div class="tenant-card-header">
        <div>
          <div class="tenant-name">${esc(t.name || 'Unnamed')}</div>
          <span class="${statusClass}">${statusLabel}</span>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-secondary btn-sm" onclick="openTenantModal('${t.id}')">Edit</button>
          <button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteTenant('${t.id}')">Delete</button>
        </div>
      </div>
      <div class="tenant-detail-grid">
        ${tenantField('Phone', t.phone)}
        ${tenantField('Email', t.email)}
        ${tenantField('Date Sold', t.date_sold ? formatDate(t.date_sold) : '')}
        ${tenantField('Price Sold At', t.price_sold ? formatCurrency(t.price_sold) : '')}
        ${tenantField('Down Payment', t.down_payment ? formatCurrency(t.down_payment) : '')}
        ${tenantField('Payment Software', t.payment_software)}
        ${tenantField('Monthly Total', t.monthly_total ? formatCurrency(t.monthly_total) : '')}
        ${tenantField('Monthly P&I', t.monthly_pi ? formatCurrency(t.monthly_pi) : '')}
        ${tenantField('Monthly Insurance', t.monthly_insurance ? formatCurrency(t.monthly_insurance) : '')}
        ${tenantField('Monthly Tax', t.monthly_tax ? formatCurrency(t.monthly_tax) : '')}
        ${tenantField('First Payment', t.first_payment ? formatDate(t.first_payment) : '')}
        ${tenantField('Loan End Date', t.loan_end_date ? formatDate(t.loan_end_date) : '')}
      </div>
      ${t.notes ? `<div style="margin-top:12px;"><label style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;">Notes</label><p style="font-size:0.9rem;margin-top:4px;white-space:pre-wrap;">${esc(t.notes)}</p></div>` : ''}
      ${paymentHtml}
      ${ledgerHtml}
    </div>
  `;
}

function tenantField(label, value) {
  if (!value) return '';
  return `<div class="tenant-detail-item"><label>${label}</label><div class="value">${esc(String(value))}</div></div>`;
}

async function togglePayment(tenantId, month) {
  const tenant = currentPropertyData.tenants.find(t => t.id === tenantId);
  if (!tenant) return;

  const existing = (tenant._payments || []).find(p => p.month === month);

  if (existing) {
    const newPaid = !existing.paid;
    const { error } = await supabase
      .from('payments')
      .update({ paid: newPaid, paid_date: newPaid ? todayMDY() : null })
      .eq('id', existing.id);

    if (error) { handleError(error, 'togglePayment'); return; }

    existing.paid = newPaid;
    existing.paid_date = newPaid ? todayMDY() : null;

    if (newPaid) {
      await autoCreateLedgerEntry(tenant, month);
    }
  } else {
    const { data: newPayment, error } = await supabase
      .from('payments')
      .insert({
        tenant_id: tenantId,
        property_id: currentPropertyId,
        month,
        amount: tenant.monthly_total || 0,
        paid: true,
        paid_date: todayMDY(),
      })
      .select()
      .single();

    if (error) { handleError(error, 'togglePayment'); return; }

    tenant._payments.push(newPayment);
    await autoCreateLedgerEntry(tenant, month);
  }

  renderTenantTab();
}

async function autoCreateLedgerEntry(tenant, month) {
  if (!tenant._ledger) tenant._ledger = [];
  const exists = tenant._ledger.find(l => l.for_month === month);
  if (exists) return;

  const entryData = {
    tenant_id: tenant.id,
    property_id: currentPropertyId,
    for_month: month,
    date_received: todayMDY(),
    amount: tenant.monthly_total || 0,
    pi: tenant.monthly_pi || 0,
    insurance: tenant.monthly_insurance || 0,
    tax: tenant.monthly_tax || 0,
    method: tenant.payment_software || '',
  };

  const { data: newEntry, error } = await supabase
    .from('ledger_entries')
    .insert(entryData)
    .select()
    .single();

  if (error) {
    handleError(error, 'autoCreateLedgerEntry');
    return;
  }

  tenant._ledger.push(newEntry);
}

function openTenantModal(tenantId) {
  const modal = document.getElementById('tenant-modal');
  const title = document.getElementById('tenant-modal-title');

  if (tenantId) {
    title.textContent = 'Edit Tenant';
    document.getElementById('tenant-edit-id').value = tenantId;
    const t = currentPropertyData.tenants.find(tn => tn.id === tenantId);
    document.getElementById('tenant-name').value = t.name || '';
    document.getElementById('tenant-phone').value = t.phone || '';
    document.getElementById('tenant-email').value = t.email || '';
    document.getElementById('tenant-date-sold').value = t.date_sold ? formatDate(t.date_sold) : '';
    document.getElementById('tenant-price-sold').value = t.price_sold || '';
    document.getElementById('tenant-down-payment').value = t.down_payment || '';
    document.getElementById('tenant-payment-software').value = t.payment_software || '';
    document.getElementById('tenant-monthly-total').value = t.monthly_total || '';
    document.getElementById('tenant-first-payment').value = t.first_payment ? formatDate(t.first_payment) : '';
    document.getElementById('tenant-monthly-pi').value = t.monthly_pi || '';
    document.getElementById('tenant-monthly-ins').value = t.monthly_insurance || '';
    document.getElementById('tenant-monthly-tax').value = t.monthly_tax || '';
    document.getElementById('tenant-move-out').value = t.loan_end_date ? formatDate(t.loan_end_date) : '';
    document.getElementById('tenant-status').value = t.status || 'current';
    document.getElementById('tenant-notes').value = t.notes || '';
  } else {
    title.textContent = 'Add Tenant';
    document.getElementById('tenant-edit-id').value = '';
    document.querySelectorAll('#tenant-modal input, #tenant-modal textarea').forEach(el => el.value = '');
    document.getElementById('tenant-status').value = 'current';
  }

  modal.style.display = 'flex';
}

function closeTenantModal() {
  document.getElementById('tenant-modal').style.display = 'none';
}

async function saveTenant() {
  const editId = document.getElementById('tenant-edit-id').value;
  const isEdit = !!editId;

  const tenantData = {
    property_id: currentPropertyId,
    name: document.getElementById('tenant-name').value,
    phone: document.getElementById('tenant-phone').value,
    email: document.getElementById('tenant-email').value,
    date_sold: document.getElementById('tenant-date-sold').value || null,
    price_sold: parseFloat(document.getElementById('tenant-price-sold').value) || null,
    down_payment: parseFloat(document.getElementById('tenant-down-payment').value) || null,
    payment_software: document.getElementById('tenant-payment-software').value,
    monthly_total: parseFloat(document.getElementById('tenant-monthly-total').value) || null,
    first_payment: document.getElementById('tenant-first-payment').value || null,
    monthly_pi: parseFloat(document.getElementById('tenant-monthly-pi').value) || null,
    monthly_insurance: parseFloat(document.getElementById('tenant-monthly-ins').value) || null,
    monthly_tax: parseFloat(document.getElementById('tenant-monthly-tax').value) || null,
    loan_end_date: document.getElementById('tenant-move-out').value || null,
    status: document.getElementById('tenant-status').value,
    notes: document.getElementById('tenant-notes').value,
  };

  if (isEdit) {
    const { error } = await supabase
      .from('tenants')
      .update(tenantData)
      .eq('id', editId);

    if (error) { handleError(error, 'saveTenant'); return; }

    const existing = currentPropertyData.tenants.find(t => t.id === editId);
    if (existing) {
      const savedPayments = existing._payments;
      const savedLedger = existing._ledger;
      Object.assign(existing, tenantData);
      existing.id = editId;
      existing._payments = savedPayments;
      existing._ledger = savedLedger;
    }
  } else {
    // If new tenant is current, move existing current tenants
    if (tenantData.status === 'current') {
      const currentTenants = currentPropertyData.tenants.filter(t => t.status === 'current');
      for (const ct of currentTenants) {
        await supabase.from('tenants').update({ status: 'moved_out' }).eq('id', ct.id);
        ct.status = 'moved_out';
      }
    }

    const { data: newTenant, error } = await supabase
      .from('tenants')
      .insert(tenantData)
      .select()
      .single();

    if (error) { handleError(error, 'saveTenant'); return; }

    newTenant._payments = [];
    newTenant._ledger = [];
    currentPropertyData.tenants.push(newTenant);
  }

  closeTenantModal();
  renderTenantTab();
}

async function deleteTenant(tenantId) {
  showConfirm('Delete this tenant?', async () => {
    // Delete related payments and ledger entries first
    await supabase.from('payments').delete().eq('tenant_id', tenantId);
    await supabase.from('ledger_entries').delete().eq('tenant_id', tenantId);

    const { error } = await supabase.from('tenants').delete().eq('id', tenantId);
    if (error) { handleError(error, 'deleteTenant'); return; }

    currentPropertyData.tenants = currentPropertyData.tenants.filter(t => t.id !== tenantId);
    renderTenantTab();
  });
}

function toggleCollapsible(header) {
  header.classList.toggle('open');
  const body = header.nextElementSibling;
  body.classList.toggle('open');
}

// ─── Ledger ──────────────────────────────────────────────
function openLedgerModal(tenantId, entryId) {
  document.getElementById('ledger-tenant-id').value = tenantId;
  document.getElementById('ledger-entry-id').value = entryId || '';

  const tenant = currentPropertyData.tenants.find(t => t.id === tenantId);

  if (entryId) {
    const entry = (tenant._ledger || []).find(e => e.id === entryId);
    if (entry) {
      document.getElementById('ledger-modal-title').textContent = 'Edit Ledger Entry';
      document.getElementById('ledger-date').value = formatDate(entry.date_received);
      document.getElementById('ledger-amount').value = entry.amount || '';
      document.getElementById('ledger-pi').value = entry.pi || '';
      document.getElementById('ledger-insurance').value = entry.insurance || '';
      document.getElementById('ledger-tax').value = entry.tax || '';
      document.getElementById('ledger-method').value = entry.method || '';
    }
  } else {
    document.getElementById('ledger-modal-title').textContent = 'Add Ledger Entry';
    document.getElementById('ledger-date').value = todayMDY();
    document.getElementById('ledger-amount').value = tenant.monthly_total || '';
    document.getElementById('ledger-pi').value = tenant.monthly_pi || '';
    document.getElementById('ledger-insurance').value = tenant.monthly_insurance || '';
    document.getElementById('ledger-tax').value = tenant.monthly_tax || '';
    document.getElementById('ledger-method').value = tenant.payment_software || '';
  }

  document.getElementById('ledger-modal').style.display = 'flex';
}

function closeLedgerModal() {
  document.getElementById('ledger-modal').style.display = 'none';
}

async function saveLedgerEntry() {
  const tenantId = document.getElementById('ledger-tenant-id').value;
  const entryId = document.getElementById('ledger-entry-id').value;
  const tenant = currentPropertyData.tenants.find(t => t.id === tenantId);
  if (!tenant) return;

  const entryData = {
    tenant_id: tenantId,
    property_id: currentPropertyId,
    date_received: document.getElementById('ledger-date').value,
    amount: parseFloat(document.getElementById('ledger-amount').value) || 0,
    pi: parseFloat(document.getElementById('ledger-pi').value) || 0,
    insurance: parseFloat(document.getElementById('ledger-insurance').value) || 0,
    tax: parseFloat(document.getElementById('ledger-tax').value) || 0,
    method: document.getElementById('ledger-method').value,
  };

  if (entryId) {
    const existing = (tenant._ledger || []).find(e => e.id === entryId);
    entryData.for_month = existing ? existing.for_month : null;

    const { error } = await supabase
      .from('ledger_entries')
      .update(entryData)
      .eq('id', entryId);

    if (error) { handleError(error, 'saveLedgerEntry'); return; }

    if (existing) Object.assign(existing, entryData, { id: entryId });
  } else {
    const { data: newEntry, error } = await supabase
      .from('ledger_entries')
      .insert(entryData)
      .select()
      .single();

    if (error) { handleError(error, 'saveLedgerEntry'); return; }

    if (!tenant._ledger) tenant._ledger = [];
    tenant._ledger.push(newEntry);
  }

  closeLedgerModal();
  renderTenantTab();
}

function editLedgerEntry(tenantId, entryId) {
  openLedgerModal(tenantId, entryId);
}

async function deleteLedgerEntry(tenantId, entryId) {
  const { error } = await supabase.from('ledger_entries').delete().eq('id', entryId);
  if (error) { handleError(error, 'deleteLedgerEntry'); return; }

  const tenant = currentPropertyData.tenants.find(t => t.id === tenantId);
  if (tenant) {
    tenant._ledger = (tenant._ledger || []).filter(e => e.id !== entryId);
  }
  renderTenantTab();
}

function exportLedgerCSV(tenantId) {
  const tenant = currentPropertyData.tenants.find(t => t.id === tenantId);
  if (!tenant || !tenant._ledger || !tenant._ledger.length) {
    alert('No ledger entries to export.');
    return;
  }

  const address = currentPropertyData.address || 'Property';
  const tenantName = tenant.name || 'Tenant';

  let csv = 'Property Address,Tenant Name,Date Received,Total Amount,Principal & Interest,Insurance,Property Tax,Payment Method\n';

  const sorted = [...tenant._ledger].sort((a, b) => {
    const da = parseMDY(a.date_received);
    const db = parseMDY(b.date_received);
    if (da && db) return da - db;
    return 0;
  });

  let yearlyTotals = {};
  sorted.forEach(entry => {
    const d = parseMDY(entry.date_received);
    const year = d ? d.getFullYear() : 'Unknown';
    if (!yearlyTotals[year]) yearlyTotals[year] = { amount: 0, pi: 0, insurance: 0, tax: 0 };
    yearlyTotals[year].amount += parseFloat(entry.amount) || 0;
    yearlyTotals[year].pi += parseFloat(entry.pi) || 0;
    yearlyTotals[year].insurance += parseFloat(entry.insurance) || 0;
    yearlyTotals[year].tax += parseFloat(entry.tax) || 0;

    csv += `"${address}","${tenantName}","${formatDate(entry.date_received)}",${entry.amount || 0},${entry.pi || 0},${entry.insurance || 0},${entry.tax || 0},"${entry.method || ''}"\n`;
  });

  csv += '\n';
  Object.keys(yearlyTotals).sort().forEach(year => {
    const yt = yearlyTotals[year];
    csv += `"","","${year} TOTAL",${yt.amount},${yt.pi},${yt.insurance},${yt.tax},""\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${address.replace(/[^a-zA-Z0-9]/g, '_')}_${tenantName.replace(/[^a-zA-Z0-9]/g, '_')}_ledger.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── Lender Tab ──────────────────────────────────────────
function renderLenderTab() {
  const prop = currentPropertyData;
  if (!prop) return;

  document.getElementById('tab-lender').innerHTML = `
    <div class="section">
      <div class="section-title">Lender Information</div>
      <div class="form-row">
        <div class="form-group">
          <label>Lender Name</label>
          <input class="inline-input" type="text" value="${esc(prop.lender_name || '')}"
            onchange="updatePropertyField('lender_name', this.value)" placeholder="Lender name">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Phone</label>
          <input class="inline-input" type="tel" value="${esc(prop.lender_phone || '')}"
            onchange="updatePropertyField('lender_phone', this.value)" placeholder="(555) 123-4567">
        </div>
        <div class="form-group">
          <label>Email</label>
          <input class="inline-input" type="email" value="${esc(prop.lender_email || '')}"
            onchange="updatePropertyField('lender_email', this.value)" placeholder="lender@email.com">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Payment Amount</label>
          <input class="inline-input" type="number" step="0.01" value="${prop.lender_payment_amount || ''}"
            onchange="updatePropertyField('lender_payment_amount', parseFloat(this.value) || null)" placeholder="1200">
        </div>
        <div class="form-group">
          <label>Number of Payments</label>
          <input class="inline-input" type="number" value="${prop.lender_num_payments || ''}"
            onchange="updatePropertyField('lender_num_payments', parseInt(this.value) || null)" placeholder="360">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Payment Start Date</label>
          <input class="inline-input" type="text" value="${prop.lender_start_date ? formatDate(prop.lender_start_date) : ''}"
            onchange="updatePropertyField('lender_start_date', this.value)" placeholder="3/16/2026">
        </div>
        <div class="form-group">
          <label>Payment End Date</label>
          <input class="inline-input" type="text" value="${prop.lender_end_date ? formatDate(prop.lender_end_date) : ''}"
            onchange="updatePropertyField('lender_end_date', this.value)" placeholder="3/16/2056">
        </div>
      </div>
      <div class="form-group">
        <label>Total Amount Loaned</label>
        <input class="inline-input" type="number" step="0.01" value="${prop.lender_total_loaned || ''}"
          onchange="updatePropertyField('lender_total_loaned', parseFloat(this.value) || null)" placeholder="180000">
      </div>
    </div>
  `;
}

// ─── Documents Tab ───────────────────────────────────────
function renderDocumentsTab() {
  const prop = currentPropertyData;
  if (!prop) return;
  const docs = prop.documents || [];

  const docsHtml = docs.map(doc => `
    <div class="list-row">
      <div class="list-row-info">
        <div class="row-primary">${esc(doc.name)}</div>
        <div class="row-secondary">Uploaded ${formatDate(doc.upload_date)}</div>
      </div>
      <div class="list-row-actions">
        <button class="btn btn-secondary btn-sm" onclick="downloadDocument('${doc.id}')">Download</button>
        <button class="btn btn-ghost btn-sm" style="color:var(--danger)" onclick="deleteDocument('${doc.id}')">Delete</button>
      </div>
    </div>
  `).join('');

  document.getElementById('tab-documents').innerHTML = `
    <div class="section">
      <div class="section-title">Documents</div>
      <button class="btn btn-secondary btn-sm" onclick="triggerDocUpload()" style="margin-bottom:12px;">+ Upload Document</button>
      ${docsHtml || '<p style="color:var(--text-muted); font-size:0.85rem;">No documents uploaded.</p>'}
    </div>
  `;
}

async function handleDocUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const docId = genId();
  const storagePath = `${currentPropertyId}/${docId}_${file.name}`;

  const { error: uploadError } = await supabase.storage
    .from('documents')
    .upload(storagePath, file, { contentType: file.type });

  if (uploadError) {
    handleError(uploadError, 'uploadDocument');
    event.target.value = '';
    return;
  }

  const { data: docRow, error: insertError } = await supabase
    .from('documents')
    .insert({
      property_id: currentPropertyId,
      name: file.name,
      storage_path: storagePath,
      upload_date: todayMDY(),
    })
    .select()
    .single();

  if (insertError) {
    handleError(insertError, 'insertDocRecord');
    event.target.value = '';
    return;
  }

  currentPropertyData.documents.push(docRow);
  renderDocumentsTab();
  event.target.value = '';
}

async function downloadDocument(docId) {
  const doc = currentPropertyData.documents.find(d => d.id === docId);
  if (!doc) return;

  const { data, error } = await supabase.storage
    .from('documents')
    .createSignedUrl(doc.storage_path, 60);

  if (error) {
    handleError(error, 'downloadDocument');
    return;
  }

  const a = document.createElement('a');
  a.href = data.signedUrl;
  a.download = doc.name;
  a.target = '_blank';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function deleteDocument(docId) {
  showConfirm('Delete this document?', async () => {
    const doc = currentPropertyData.documents.find(d => d.id === docId);
    if (!doc) return;

    if (doc.storage_path) {
      await supabase.storage.from('documents').remove([doc.storage_path]);
    }

    const { error } = await supabase.from('documents').delete().eq('id', docId);
    if (error) { handleError(error, 'deleteDocument'); return; }

    currentPropertyData.documents = currentPropertyData.documents.filter(d => d.id !== docId);
    renderDocumentsTab();
  });
}

// ─── Add/Edit Property Modal ─────────────────────────────
let pendingThumbnailFile = null;

function openAddPropertyModal() {
  document.getElementById('property-modal-title').textContent = 'Add Property';
  document.getElementById('prop-edit-id').value = '';
  document.getElementById('prop-address').value = '';
  document.getElementById('prop-price').value = '';
  document.getElementById('prop-date').value = '';
  document.getElementById('prop-beds').value = '';
  document.getElementById('prop-baths').value = '';
  document.getElementById('prop-sqft').value = '';
  document.getElementById('prop-lot').value = '';
  document.getElementById('prop-paidoff').checked = false;
  document.getElementById('prop-thumb-preview').style.display = 'none';
  document.getElementById('prop-thumb-preview').src = '';
  document.getElementById('prop-thumb-clear').style.display = 'none';
  document.getElementById('prop-thumb-input').value = '';
  pendingThumbnailFile = null;
  document.getElementById('property-modal').style.display = 'flex';
}

function openEditPropertyModal(prop) {
  document.getElementById('property-modal-title').textContent = 'Edit Property';
  document.getElementById('prop-edit-id').value = prop.id;
  document.getElementById('prop-address').value = prop.address || '';
  document.getElementById('prop-price').value = prop.purchase_price || '';
  document.getElementById('prop-date').value = prop.date_purchased ? formatDate(prop.date_purchased) : '';
  document.getElementById('prop-beds').value = prop.beds ?? '';
  document.getElementById('prop-baths').value = prop.baths ?? '';
  document.getElementById('prop-sqft').value = prop.sqft || '';
  document.getElementById('prop-lot').value = prop.lot_size || '';
  document.getElementById('prop-paidoff').checked = !!prop.paid_off;

  if (prop.thumbnail_url) {
    document.getElementById('prop-thumb-preview').src = prop.thumbnail_url;
    document.getElementById('prop-thumb-preview').style.display = 'block';
    document.getElementById('prop-thumb-clear').style.display = 'inline-block';
  } else {
    document.getElementById('prop-thumb-preview').style.display = 'none';
    document.getElementById('prop-thumb-clear').style.display = 'none';
  }

  pendingThumbnailFile = null;
  document.getElementById('property-modal').style.display = 'flex';
}

function editCurrentProperty() {
  if (!currentPropertyData) return;
  openEditPropertyModal(currentPropertyData);
}

function closePropertyModal() {
  document.getElementById('property-modal').style.display = 'none';
}

function handleThumbnailSelect(event) {
  const file = event.target.files[0];
  if (!file) return;
  pendingThumbnailFile = file;
  const url = URL.createObjectURL(file);
  document.getElementById('prop-thumb-preview').src = url;
  document.getElementById('prop-thumb-preview').style.display = 'block';
  document.getElementById('prop-thumb-clear').style.display = 'inline-block';
}

function clearThumbnail() {
  pendingThumbnailFile = '__clear__';
  document.getElementById('prop-thumb-preview').src = '';
  document.getElementById('prop-thumb-preview').style.display = 'none';
  document.getElementById('prop-thumb-clear').style.display = 'none';
  document.getElementById('prop-thumb-input').value = '';
}

async function saveProperty() {
  const address = document.getElementById('prop-address').value.trim();
  if (!address) {
    alert('Address is required.');
    return;
  }

  const btn = document.getElementById('save-property-btn');
  btn.disabled = true;
  btn.textContent = 'Saving…';

  const editId = document.getElementById('prop-edit-id').value;
  const isEdit = !!editId;

  const propData = {
    address,
    purchase_price: parseFloat(document.getElementById('prop-price').value) || null,
    date_purchased: document.getElementById('prop-date').value || null,
    beds: document.getElementById('prop-beds').value !== '' ? parseFloat(document.getElementById('prop-beds').value) : null,
    baths: document.getElementById('prop-baths').value !== '' ? parseFloat(document.getElementById('prop-baths').value) : null,
    sqft: document.getElementById('prop-sqft').value !== '' ? parseInt(document.getElementById('prop-sqft').value) : null,
    lot_size: document.getElementById('prop-lot').value.trim() || null,
    paid_off: document.getElementById('prop-paidoff').checked,
  };

  try {
    if (isEdit) {
      // Handle thumbnail
      if (pendingThumbnailFile === '__clear__') {
        // Remove old thumbnail from storage
        const existingProp = dashboardProperties.find(p => p.id === editId) || currentPropertyData;
        if (existingProp && existingProp.thumbnail_path) {
          await supabase.storage.from('photos').remove([existingProp.thumbnail_path]);
        }
        propData.thumbnail_url = null;
        propData.thumbnail_path = null;
      } else if (pendingThumbnailFile && pendingThumbnailFile !== '__clear__') {
        const compressed = await compressForThumbnail(pendingThumbnailFile);
        const thumbId = genId();
        const thumbPath = `${editId}/thumb_${thumbId}.jpg`;

        // Remove old thumbnail
        const existingProp = dashboardProperties.find(p => p.id === editId) || currentPropertyData;
        if (existingProp && existingProp.thumbnail_path) {
          await supabase.storage.from('photos').remove([existingProp.thumbnail_path]);
        }

        const { error: upErr } = await supabase.storage
          .from('photos')
          .upload(thumbPath, compressed, { contentType: 'image/jpeg' });

        if (upErr) { handleError(upErr, 'uploadThumbnail'); return; }

        const { data: urlData } = supabase.storage.from('photos').getPublicUrl(thumbPath);
        propData.thumbnail_url = urlData.publicUrl;
        propData.thumbnail_path = thumbPath;
      }

      const { error } = await supabase
        .from('properties')
        .update(propData)
        .eq('id', editId);

      if (error) { handleError(error, 'saveProperty'); return; }

      // Update local state
      if (currentPropertyData && currentPropertyData.id === editId) {
        Object.assign(currentPropertyData, propData);
        document.getElementById('detail-address').textContent = propData.address;
        renderPropertyInfoTab();
      }
    } else {
      // Insert new property
      const { data: newProp, error } = await supabase
        .from('properties')
        .insert(propData)
        .select()
        .single();

      if (error) { handleError(error, 'saveProperty'); return; }

      // Upload thumbnail if provided
      if (pendingThumbnailFile && pendingThumbnailFile !== '__clear__') {
        const compressed = await compressForThumbnail(pendingThumbnailFile);
        const thumbId = genId();
        const thumbPath = `${newProp.id}/thumb_${thumbId}.jpg`;

        const { error: upErr } = await supabase.storage
          .from('photos')
          .upload(thumbPath, compressed, { contentType: 'image/jpeg' });

        if (!upErr) {
          const { data: urlData } = supabase.storage.from('photos').getPublicUrl(thumbPath);
          await supabase.from('properties').update({
            thumbnail_url: urlData.publicUrl,
            thumbnail_path: thumbPath,
          }).eq('id', newProp.id);
        }
      }
    }

    pendingThumbnailFile = null;
    closePropertyModal();
    await renderDashboard();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save Property';
  }
}

async function deleteCurrentProperty() {
  showConfirm('Delete this property and all its data?', async () => {
    const propId = currentPropertyId;

    // Delete all related data
    const tenants = currentPropertyData.tenants || [];
    const tenantIds = tenants.map(t => t.id);
    if (tenantIds.length > 0) {
      await supabase.from('payments').delete().in('tenant_id', tenantIds);
      await supabase.from('ledger_entries').delete().in('tenant_id', tenantIds);
    }
    await supabase.from('tenants').delete().eq('property_id', propId);
    await supabase.from('notes').delete().eq('property_id', propId);
    await supabase.from('expenses').delete().eq('property_id', propId);

    // Delete photos from storage
    const photos = currentPropertyData.photos || [];
    const photoPaths = photos.map(p => p.storage_path).filter(Boolean);
    if (currentPropertyData.thumbnail_path) photoPaths.push(currentPropertyData.thumbnail_path);
    if (photoPaths.length > 0) {
      await supabase.storage.from('photos').remove(photoPaths);
    }
    await supabase.from('photos').delete().eq('property_id', propId);

    // Delete documents from storage
    const docs = currentPropertyData.documents || [];
    const docPaths = docs.map(d => d.storage_path).filter(Boolean);
    if (docPaths.length > 0) {
      await supabase.storage.from('documents').remove(docPaths);
    }
    await supabase.from('documents').delete().eq('property_id', propId);

    // Delete property itself
    const { error } = await supabase.from('properties').delete().eq('id', propId);
    if (error) { handleError(error, 'deleteProperty'); return; }

    await goBack();
  });
}

// ─── File Input Triggers ─────────────────────────────────
function triggerGalleryUpload() {
  const input = document.getElementById('gallery-upload-global');
  input.value = '';
  input.click();
}

function triggerDocUpload() {
  const input = document.getElementById('doc-upload-global');
  input.value = '';
  input.click();
}

document.getElementById('gallery-upload-global').addEventListener('change', handleGalleryUpload);
document.getElementById('doc-upload-global').addEventListener('change', handleDocUpload);

// ─── Keyboard Navigation ────────────────────────────────
document.addEventListener('keydown', (e) => {
  const viewer = document.getElementById('gallery-viewer');
  if (viewer && viewer.style.display === 'flex') {
    if (e.key === 'Escape') { viewer.style.display = 'none'; }
    else if (e.key === 'ArrowLeft') { galleryPrev(); }
    else if (e.key === 'ArrowRight') { galleryNext(); }
  }
});

// ─── Auth State Listener & Init ──────────────────────────
supabase.auth.onAuthStateChange(async (event, session) => {
  if (session) {
    showPage('dashboard-page');
    await renderDashboard();
  } else {
    showPage('login-page');
  }
});

// Check initial session
(async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    showPage('dashboard-page');
    await renderDashboard();
  } else {
    showPage('login-page');
  }
})();
