import { firebaseConfig, firebaseEnabled } from "./firebase-config.js";

const app = document.querySelector("#app");
const toastEl = document.querySelector("#toast");
const SERVICE = {
  boarding: { label: "Home boarding", icon: "⌂" },
  fostering: { label: "Long-term fostering", icon: "♡" },
  walking: { label: "Dog walking", icon: "↗" }
};
const roleText = { owner: "Pet owner", host: "Host / sitter", coadopter: "Remote co-adopter", walker: "Dog walker" };
const colors = ["sage", "peach", "lilac", "yellow"];
const key = "petfoster_demo_v1";

function esc(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function h(markup, values) {
  return markup.replace(/{{(\w+)}}/g, function (_, name) { return values[name] == null ? "" : values[name]; });
}
function initials(name) {
  return String(name || "PF").trim().split(/\s+/).slice(0, 2).map(function (x) { return x[0] || ""; }).join("").toUpperCase();
}
function plusDays(n) {
  const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10);
}
function fmtDate(value) {
  if (!value) return "Date to be arranged";
  const date = new Date(value.length === 10 ? value + "T12:00:00" : value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", year: "numeric" }).format(date);
}
function fmtDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
function statusName(value) { return String(value || "pending").replaceAll("-", " "); }
function serviceName(value) { return SERVICE[value] ? SERVICE[value].label : "Pet care"; }
function showToast(message) {
  toastEl.textContent = message; toastEl.classList.add("show");
  clearTimeout(toastEl.timer); toastEl.timer = setTimeout(function () { toastEl.classList.remove("show"); }, 2800);
}

const seedProfiles = [
  { id: "host-melissa", name: "Melissa Wong", city: "Sibu, Sarawak", title: "A calm home for little paws", bio: "I work from home and welcome small dogs into our family home. I share daily photos and care notes.", services: ["boarding", "fostering"], rateBoarding: 24, rateWalking: 18, availableFrom: plusDays(1), availableTo: plusDays(60), availability: "Weekdays and school holidays", tags: ["Work-from-home", "Small dogs", "Photo updates"], rating: "New", reviews: 0, tone: "green" },
  { id: "host-daniel", name: "Daniel Ting", city: "Sibu, Sarawak", title: "Walks and home visits with care", bio: "Happy to help with regular walks and short stays. I learn each dog\'s routine before we begin.", services: ["boarding", "walking"], rateBoarding: 28, rateWalking: 16, availableFrom: plusDays(1), availableTo: plusDays(60), availability: "Evenings and weekends", tags: ["Daily walks", "Flexible hours", "Routine-led"], rating: "New", reviews: 0, tone: "" },
  { id: "host-amira", name: "Amira J.", city: "Sibu, Sarawak", title: "Patient foster care, one pet at a time", bio: "I can provide a quiet temporary home and coordinate updates with co-adopters throughout the placement.", services: ["fostering", "boarding"], rateBoarding: 22, rateWalking: 0, availableFrom: plusDays(1), availableTo: plusDays(60), availability: "By arrangement", tags: ["Quiet home", "Foster updates", "Cats welcome"], rating: "New", reviews: 0, tone: "purple" },
  { id: "host-jason", name: "Jason Lee", city: "Sibu, Sarawak", title: "Neighbourhood walks, at your dog\'s pace", bio: "Short walks, relaxed routes and a simple note after every walk. Happy to discuss your dog\'s needs first.", services: ["walking"], rateBoarding: 0, rateWalking: 15, availability: "Mornings and late afternoons", tags: ["Walk updates", "One dog at a time", "Local routes"], rating: "New", reviews: 0, tone: "" }
];

function demoSeed() {
  return {
    requests: [
      { id: "sample-board", kind: "boarding", ownerUid: "demo-owner", providerUid: "host-melissa", ownerName: "Rina Tan", providerName: "Melissa Wong", petName: "Milo", startDate: plusDays(9), endDate: plusDays(12), status: "pending", careNotes: "Milo eats twice a day and enjoys a quiet space.", sample: true, updates: [], milestones: [] },
      { id: "sample-foster", kind: "fostering", ownerUid: "demo-owner", providerUid: "host-amira", ownerName: "Rina Tan", providerName: "Amira J.", petName: "Luna", status: "active", careNeeds: "Needs a calm home and regular medication reminders.", placementDetails: "Temporary care while the owner arranges suitable housing.", coAdopters: ["Rina Tan", "Wei Ling"], outcome: "To be agreed by participants", sample: true, updates: [{ text: "Luna settled in and ate well today.", date: plusDays(-1), author: "Amira J.", health: "Settling in", media: [] }], milestones: [{ title: "First week check-in", date: plusDays(5), note: "Review the care routine together." }] },
      { id: "sample-walk", kind: "walking", ownerUid: "demo-owner", providerUid: "host-jason", ownerName: "Rina Tan", providerName: "Jason Lee", petName: "Milo", walkDate: plusDays(2), walkTime: "17:00", duration: "30 minutes", status: "confirmed", careNotes: "Use the green harness; Milo prefers a slower pace.", sample: true, updates: [], milestones: [] }
    ],
    pets: [
      { id: "pet-milo", name: "Milo", species: "Dog", age: "3 years", notes: "Friendly, enjoys a gentle routine." },
      { id: "pet-luna", name: "Luna", species: "Cat", age: "2 years", notes: "Needs a quiet room." }
    ],
    profile: { id: "demo-owner", name: "Your demo profile", city: "Sibu, Sarawak", title: "A caring pet community member", bio: "Tell local caregivers about your pets, routines and the care you are looking for.", services: [], rateBoarding: "", rateWalking: "", availability: "", tags: [], initials: "YO" },
    session: null
  };
}
class DemoBackend {
  constructor() {
    try { this.data = JSON.parse(localStorage.getItem(key)); } catch (_) { this.data = null; }
    if (!this.data) { this.data = demoSeed(); this.save(); }
  }
  save() { localStorage.setItem(key, JSON.stringify(this.data)); }
  async getUser() { return this.data.session; }
  async signIn(email) {
    const name = email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, function (m) { return m.toUpperCase(); });
    this.data.session = { uid: "demo-" + email.toLowerCase(), displayName: name, email: email, demo: true }; this.save(); return this.data.session;
  }
  async signUp(name, email) {
    this.data.session = { uid: "demo-" + email.toLowerCase(), displayName: name, email: email, demo: true };
    this.data.profile = Object.assign({}, this.data.profile, { id: this.data.session.uid, name: name, initials: initials(name) }); this.save(); return this.data.session;
  }
  async signOut() { this.data.session = null; this.save(); }
  async getProfiles() {
    const reviews = this.data.reviews || {};
    return seedProfiles.concat(this.data.extraProfiles || []).map(function (profile) {
      const recent = reviews[profile.id] || [];
      const average = recent.length ? recent.reduce(function (sum, review) { return sum + Number(review.rating || 0); }, 0) / recent.length : 0;
      return Object.assign({}, profile, { reviews: recent.length, rating: recent.length ? average.toFixed(1) : "New", recentReviews: recent.slice(0, 3) });
    });
  }
  async getRequests() { return this.data.requests; }
  async getPets() { return this.data.pets; }
  async getProfile() { return this.data.profile; }
  async saveProfile(profile) {
    this.data.profile = Object.assign({}, this.data.profile, profile, { initials: initials(profile.name || this.data.profile.name) });
    this.data.extraProfiles = this.data.extraProfiles || [];
    this.data.extraProfiles = this.data.extraProfiles.filter((item) => item.id !== this.data.profile.id);
    if ((this.data.profile.services || []).length) this.data.extraProfiles.push(this.data.profile);
    this.save(); return this.data.profile;
  }
  async createPet(pet) {
    const item = Object.assign({ id: "pet-" + crypto.randomUUID().slice(0, 8) }, pet);
    this.data.pets.push(item); this.save(); return item;
  }
  async createRequest(kind, values, provider) {
    if (this.data.session && provider.id === this.data.session.uid) throw new Error("Choose a different caregiver for this request.");
    if (kind === "boarding") {
      if (provider.availableFrom && values.startDate < provider.availableFrom) throw new Error("Those dates are outside this caregiver's listed availability.");
      if (provider.availableTo && values.endDate > provider.availableTo) throw new Error("Those dates are outside this caregiver's listed availability.");
      const overlap = this.data.requests.some(function (item) {
        return item.kind === "boarding" && item.providerUid === provider.id && ["confirmed", "in-care"].includes(item.status)
          && values.startDate < item.endDate && values.endDate > item.startDate;
      });
      if (overlap) throw new Error("The caregiver already has a confirmed stay during those dates.");
    }
    const item = Object.assign({
      id: "req-" + crypto.randomUUID().slice(0, 8), kind: kind, ownerUid: this.data.session ? this.data.session.uid : "demo-owner",
      ownerName: this.data.session ? this.data.session.displayName : "Demo owner", providerUid: provider.id, providerName: provider.name,
      status: "pending", sample: false, updates: [], milestones: [], createdAt: new Date().toISOString()
    }, values);
    this.data.requests.unshift(item); this.save(); return item;
  }
  async changeStatus(request, status) {
    const item = this.data.requests.find(function (x) { return x.id === request.id; });
    if (item && item.kind === "boarding" && status === "confirmed") {
      const collision = this.data.requests.some(function (stay) {
        return stay.id !== item.id && stay.kind === "boarding" && stay.providerUid === item.providerUid
          && ["confirmed", "in-care"].includes(stay.status) && item.startDate < stay.endDate && item.endDate > stay.startDate;
      });
      if (collision) throw new Error("Another confirmed stay now uses some of these dates.");
    }
    if (item) {
      item.status = status; item.updatedAt = new Date().toISOString();
      if (item.kind === "boarding" && status === "in-care") item.checkedInAt = item.updatedAt;
      if (item.kind === "boarding" && status === "completed") item.checkedOutAt = item.updatedAt;
      this.save();
    }
    return item;
  }
  async addUpdate(request, entry) {
    const item = this.data.requests.find(function (x) { return x.id === request.id; });
    item.updates = item.updates || [];
    item.updates.unshift(Object.assign({}, entry, {
      author: this.data.session ? this.data.session.displayName : "Demo participant", date: new Date().toISOString(),
      media: (entry.files || []).map(function (file) { return { name: file.name, type: file.type }; })
    }));
    this.save(); return item;
  }
  async addMilestone(request, milestone) {
    const item = this.data.requests.find(function (x) { return x.id === request.id; });
    item.milestones = item.milestones || [];
    item.milestones.push(Object.assign({}, milestone, { createdAt: new Date().toISOString(), author: this.data.session ? this.data.session.displayName : "Demo participant" }));
    if (milestone.outcome) item.outcome = milestone.outcome;
    this.save(); return item;
  }
  async addReview(request, values) {
    const profileId = request.providerUid;
    this.data.reviews = this.data.reviews || {};
    this.data.reviews[profileId] = this.data.reviews[profileId] || [];
    this.data.reviews[profileId].unshift({ ownerName: this.data.session ? this.data.session.displayName : "Demo owner", rating: Number(values.rating), comment: values.comment, createdAt: new Date().toISOString() });
    const item = this.data.requests.find(function (x) { return x.id === request.id; });
    if (item) item.reviewed = true;
    this.save(); return true;
  }
  async addCoAdopter(request, email) {
    const item = this.data.requests.find(function (x) { return x.id === request.id; });
    item.coAdopters = item.coAdopters || [];
    if (!item.coAdopters.includes(email)) item.coAdopters.push(email);
    this.save(); return true;
  }
  async addCoAdopter(request, email) {
    const item = this.data.requests.find(function (x) { return x.id === request.id; });
    item.coAdopters = item.coAdopters || [];
    if (!item.coAdopters.includes(email)) item.coAdopters.push(email);
    this.save(); return true;
  }
  async uploadIntro(file) { return { name: file.name, type: file.type, demo: true }; }
  async uploadProfilePhoto(file) { return { name: file.name, type: file.type, demo: true }; }
}

const state = {
  view: "explore", service: "all", role: "owner", profiles: [], requests: [], pets: [], profile: null, user: null,
  modal: "", modalKind: "boarding", modalProvider: "", modalId: "", selectedPlacement: "", query: "", authMode: "signin", accountMenuOpen: false
};
let backend = new DemoBackend();
function profileById(id) { return state.profiles.find(function (p) { return p.id === id; }) || { id: id, name: "Caregiver", city: "Sibu, Sarawak" }; }

function petArt() {
  return '<svg class="art-dog" viewBox="0 0 450 360" role="img" aria-label="Illustration of a relaxed dog at home">' +
  '<ellipse cx="230" cy="313" rx="140" ry="18" fill="#b8c9b4" opacity=".58"/><path d="M75 300c2-65 17-102 47-117 16-9 38-12 69-12h87c42 0 71 23 80 64 8 37 4 51-8 65z" fill="#f1d6b8"/>' +
  '<path d="M116 207c-17-25-21-54-12-83 8-27 21-36 37-27 21 12 21 50 2 95" fill="#8f674b"/><path d="M293 204c30-12 42-38 34-73-7-31-23-40-41-25-18 15-18 52-4 91" fill="#8f674b"/>' +
  '<ellipse cx="221" cy="179" rx="102" ry="91" fill="#bd8d65"/><path d="M151 105c-14-28-12-58 3-67 20-12 42 13 48 48" fill="#8f674b"/><path d="M246 86c11-34 34-55 51-45 16 10 16 39 3 67" fill="#8f674b"/>' +
  '<ellipse cx="186" cy="174" rx="8" ry="10" fill="#302920"/><ellipse cx="255" cy="174" rx="8" ry="10" fill="#302920"/><ellipse cx="220" cy="202" rx="15" ry="11" fill="#46352b"/>' +
  '<path d="M219 212c-2 16-14 23-26 16m27-16c3 16 14 23 26 15" fill="none" stroke="#694a39" stroke-width="4" stroke-linecap="round"/><path d="M146 286c20-19 44-19 67-5 15 9 25 9 40 0 25-15 48-14 69 5v25H145z" fill="#f8eddb"/>' +
  '<path d="M99 295c-12-5-22-2-29 7m273-2c20-3 33 4 39 18" fill="none" stroke="#8f674b" stroke-width="13" stroke-linecap="round"/></svg>';
}
function navMarkup() {
  const links = [["explore", "Explore care"], ["dashboard", "My space"], ["hub", "Foster hub"], ["profile", "Caregiver profile"]];
  const navLinks = links.map(function (pair) {
    return h('<button class="nav-link {{active}}" data-view="{{view}}">{{label}}</button>', { active: state.view === pair[0] ? "active" : "", view: pair[0], label: pair[1] });
  }).join("");
  const roles = firebaseEnabled ? "" : h('<select class="demo-select" aria-label="Preview role" data-role><option value="owner" {{owner}}>Preview: Pet owner</option><option value="host" {{host}}>Preview: Host / sitter</option><option value="coadopter" {{coadopter}}>Preview: Remote co-adopter</option><option value="walker" {{walker}}>Preview: Dog walker</option></select>', {
    owner: state.role === "owner" ? "selected" : "", host: state.role === "host" ? "selected" : "",
    coadopter: state.role === "coadopter" ? "selected" : "", walker: state.role === "walker" ? "selected" : ""
  });
  const account = state.user ? h('<div class="account-control"><button class="avatar-button" data-action="account-menu" title="Account menu" aria-label="Account menu" aria-expanded="{{expanded}}">{{photo}}</button>{{menu}}</div>', {
    expanded: state.accountMenuOpen ? "true" : "false",
    photo: state.user.photoURL ? '<img src="' + esc(state.user.photoURL) + '" alt="">' : esc(initials(state.user.displayName)),
    menu: state.accountMenuOpen ? h('<div class="account-dropdown" role="menu"><div class="account-menu-user"><strong>{{name}}</strong><small>{{email}}</small></div><button role="menuitem" data-action="change-account">Change to other account</button><button role="menuitem" class="account-logout" data-action="signout">Log out</button></div>', { name: esc(state.user.displayName), email: esc(state.user.email || "") }) : ""
  }) : '<button class="btn btn-quiet btn-small" data-action="auth-open">Sign in</button>';
  return '<header class="topbar"><div class="topbar-inner"><a class="brand" href="#" data-view="explore"><span class="brand-mark"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.1a4.2 4.2 0 0 1 7.5 2.7C19.5 15.4 12 20 12 20Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M6.5 12h3l1.4-2.3 2.2 4.6 1.4-2.3h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span>Pet<em>Foster</em></span></a><nav class="main-nav" id="main-nav">' + navLinks + '</nav><div class="top-actions">' + roles + account + '<button class="mobile-menu" data-action="menu" aria-label="Open menu">☰</button></div></div></header>';
}
function coverCard(profile, i, kind) {
  const service = SERVICE[kind] ? kind : "boarding";
  const label = service === "fostering" ? "Fostering" : service === "walking" ? "Dog walking" : "Home boarding";
  const rate = service === "walking" ? profile.rateWalking : profile.rateBoarding;
  const suffix = service === "walking" ? "/ walk" : "/ night";
  const tags = (profile.tags || []).slice(0, 3).map(function (x) { return h('<span class="tag">{{tag}}</span>', { tag: esc(x) }); }).join("");
  const rating = profile.reviews ? "★ " + esc(profile.rating) + ' <span>(' + esc(profile.reviews) + " reviews)</span>" : "Local caregiver";
  const intro = profile.introUrl ? '<button class="text-link" data-action="intro" data-url="' + esc(profile.introUrl) + '">▶ Watch introduction</button>' : "";
  const avatar = profile.profilePhotoUrl ? '<img src="' + esc(profile.profilePhotoUrl) + '" alt="" loading="lazy">' : esc(profile.initials || initials(profile.name));
  const price = rate ? "RM " + esc(rate) + ' <small>' + suffix + "</small>" : 'Discuss <small>by arrangement</small>';
  const pet = '<div class="pet-doodle"><span class="pet-leaf"></span><span class="pet-face"><i class="pet-eyes"></i><i class="pet-nose"></i><i class="pet-mouth"></i></span><span class="pet-paw"></span></div>';
  return h('<article class="care-card"><div class="card-cover {{color}}">{{pet}}<span class="cover-label">{{label}} · {{city}}</span><button class="heart-btn" aria-label="Save caregiver" data-action="favorite">♡</button></div><div class="care-content"><div class="profile-row"><span class="profile-avatar {{tone}}">{{initials}}</span><span class="profile-meta"><strong>{{name}}</strong><small>{{availability}}</small></span><span class="verified">● {{ratingNew}}</span></div><h3>{{title}}</h3><p>{{bio}}</p><div class="card-tags">{{tags}}</div>{{intro}}<div class="price-row"><span class="price">{{price}}</span><span class="rating">{{rating}}</span></div><button class="btn btn-primary btn-small card-request" data-action="request" data-kind="{{kind}}" data-provider="{{id}}">{{button}} <span>→</span></button></div></article>', {
    color: colors[i % colors.length], pet: pet, label: label, city: esc(profile.city || "Sibu, Sarawak"), tone: esc(profile.tone || ""),
    initials: avatar, name: esc(profile.name), availability: esc(profile.availability || "By arrangement"),
    ratingNew: esc(profile.rating || "New"), title: esc(profile.title || "Care that fits your pet"), bio: esc(profile.bio || "A local caregiver ready to talk about your pet\'s routine."),
    tags: tags, intro: intro, price: price, rating: rating, kind: service, id: esc(profile.id),
    button: service === "fostering" ? "Ask about fostering" : service === "walking" ? "Request a walk" : "Request a stay"
  });
}
function filteredProfiles() {
  const q = state.query.toLowerCase();
  return state.profiles.filter(function (p) {
    const services = !state.service || state.service === "all" || (p.services || []).includes(state.service);
    const text = [p.name, p.city, p.title, p.bio].concat(p.tags || []).join(" ").toLowerCase();
    return services && (!q || text.includes(q));
  });
}

function explorePage() {
  const profiles = filteredProfiles();
  const cards = profiles.length ? '<div class="cards-grid">' + profiles.map(function (p, i) {
    const kind = state.service === "all" ? (p.services.includes("boarding") ? "boarding" : p.services[0]) : state.service;
    return coverCard(p, i, kind);
  }).join("") + "</div>" : '<div class="panel empty"><div class="empty-icon">⌕</div><strong>No matching demo caregivers</strong><p>Try a different service or search.</p><button class="btn btn-quiet btn-small" data-action="clear-search">Clear search</button></div>';
  return '<main class="page"><section class="hero"><div class="hero-copy"><span class="eyebrow">Local care, built around your pet</span><h1>Good care is<br><span>closer than you think.</span></h1><p>Find a nearby person for a short stay, a longer foster placement or a neighbourhood walk. Start with a conversation about the care your pet needs.</p>' +
    '<form class="searchbox" data-form="search"><div class="field-compact"><label for="search-city">Your area</label><input id="search-city" name="query" value="' + esc(state.query) + '" placeholder="Try Sibu, Sarawak"></div><div class="field-compact"><label for="search-service">Care needed</label><select id="search-service" name="service">' +
    '<option value="all" ' + (state.service === "all" ? "selected" : "") + '>Any service</option><option value="boarding" ' + (state.service === "boarding" ? "selected" : "") + '>Home boarding</option><option value="fostering" ' + (state.service === "fostering" ? "selected" : "") + '>Long-term fostering</option><option value="walking" ' + (state.service === "walking" ? "selected" : "") + '>Dog walking</option></select></div><button class="btn btn-primary" type="submit">Find care →</button></form>' +
    '<div class="hero-foot"><span class="avatar-stack"><span>MW</span><span>DT</span><span>AJ</span></span><span>Demo listings near Sibu · Discuss care and fees directly</span></div></div><div class="hero-art"><span class="sun"></span>' + petArt() + '<div class="art-note note-top"><strong>Little updates, every day</strong><small>Photos and care notes from the host</small></div><div class="art-note note-bottom"><strong>One community. Three care paths.</strong><small>Stay · Foster · Walk</small></div></div></section>' +
    '<div class="section-head"><div><span class="eyebrow">Browse the community</span><h2 class="serif">Care with a local touch</h2><p>Explore sample caregiver profiles and choose a workflow.</p></div><button class="text-link" data-view="how">How PetFoster works →</button></div>' +
    '<div class="filters"><button class="filter-pill ' + (state.service === "all" ? "active" : "") + '" data-service="all">All care</button><button class="filter-pill ' + (state.service === "boarding" ? "active" : "") + '" data-service="boarding">Home boarding</button><button class="filter-pill ' + (state.service === "fostering" ? "active" : "") + '" data-service="fostering">Long-term fostering</button><button class="filter-pill ' + (state.service === "walking" ? "active" : "") + '" data-service="walking">Dog walking</button></div>' + cards +
    '<section class="how-strip"><div class="how-strip-head"><div><span class="eyebrow">Simple by design</span><h2 class="serif">Three services, each with its own flow</h2></div><button class="btn btn-quiet btn-small" data-view="how">See how it works →</button></div><div class="steps-grid"><div class="step-card"><span class="step-number">01</span><div><strong>Short-term home boarding</strong><p>Request dates, agree the care plan and record check-in and check-out.</p></div></div><div class="step-card"><span class="step-number">02</span><div><strong>Long-term fostering</strong><p>Share placement needs, coordinate co-adopters and record agreed milestones.</p></div></div><div class="step-card"><span class="step-number">03</span><div><strong>Dog walking</strong><p>Choose a time, get the walk confirmed and record a completion update.</p></div></div></div></section>' +
    '<div class="section-head"><div><span class="eyebrow">A little more reassurance</span><h2 class="serif">Get to know the care before it starts</h2></div></div><div class="trust-grid"><article class="trust-card"><span class="trust-icon">◉</span><h3>Introductions and home tours</h3><p>Caregivers can share a short video introduction or virtual home tour to support an initial conversation.</p></article><article class="trust-card"><span class="trust-icon">▤</span><h3>Daily digital care logs</h3><p>Hosts can add a brief health note with photos or video updates during boarding or fostering.</p></article><article class="trust-card"><span class="trust-icon">♡</span><h3>Clear care preferences</h3><p>Profiles can describe pet needs, service rates, availability and caregiver experience.</p></article></div></main>';
}

function requestCard(r) {
  const kind = SERVICE[r.kind] || SERVICE.boarding;
  const owner = !firebaseEnabled ? state.role === "owner" : state.user && state.user.uid === r.ownerUid;
  const provider = !firebaseEnabled ? ["host", "walker"].includes(state.role) : state.user && state.user.uid === r.providerUid;
  const date = r.kind === "walking" ? fmtDate(r.walkDate) + " · " + esc(r.walkTime || "") : r.kind === "fostering" ? "Long-term placement" : fmtDate(r.startDate) + " – " + fmtDate(r.endDate);
  let actions = "";
  if (r.status === "pending" && provider) actions += '<button class="btn btn-primary btn-small" data-action="status" data-id="' + esc(r.id) + '" data-next="' + (r.kind === "fostering" ? "active" : "confirmed") + '">Accept request</button><button class="btn btn-quiet btn-small" data-action="status" data-id="' + esc(r.id) + '" data-next="declined">Decline</button>';
  if (r.kind === "boarding" && r.status === "confirmed" && provider) actions += '<button class="btn btn-quiet btn-small" data-action="status" data-id="' + esc(r.id) + '" data-next="in-care">Record check-in</button>';
  if (r.kind === "boarding" && r.status === "in-care" && provider) actions += '<button class="btn btn-quiet btn-small" data-action="status" data-id="' + esc(r.id) + '" data-next="completed">Record check-out</button>';
  if (r.kind === "walking" && r.status === "confirmed" && provider) actions += '<button class="btn btn-quiet btn-small" data-action="walk-complete" data-id="' + esc(r.id) + '">Complete walk + add update</button>';
  if (r.kind === "fostering" && r.status === "active") actions += '<button class="btn btn-quiet btn-small" data-action="select-placement" data-id="' + esc(r.id) + '">Open foster hub</button>';
  if ((r.status === "active" || r.status === "in-care" || (r.kind === "walking" && r.status === "confirmed")) && provider) actions += '<button class="btn btn-plain btn-small" data-action="update" data-id="' + esc(r.id) + '">Add care update</button>';
  if ((r.updates || []).length) actions += '<button class="btn btn-plain btn-small" data-action="view-updates" data-id="' + esc(r.id) + '">View care updates (' + r.updates.length + ')</button>';
  if (r.status === "completed" && owner && !r.reviewed) actions += '<button class="btn btn-quiet btn-small" data-action="review" data-id="' + esc(r.id) + '">Review caregiver</button>';
  if (owner && ["pending", "confirmed"].includes(r.status)) actions += '<button class="btn btn-plain btn-small" data-action="status" data-id="' + esc(r.id) + '" data-next="cancelled">Cancel request</button>';
  const details = r.kind === "fostering" ? (r.careNeeds || "Placement needs to be discussed.") : (r.careNotes || "Care notes can be discussed with the caregiver.");
  const stayRecords = r.kind === "boarding" ? ((r.checkedInAt ? '<span class="tag">Checked in: ' + esc(fmtDateTime(r.checkedInAt)) + '</span> ' : '') + (r.checkedOutAt ? '<span class="tag">Checked out: ' + esc(fmtDateTime(r.checkedOutAt)) + '</span>' : '')) : "";
  const label = provider ? "Owner: " : "Caregiver: ";
  return '<article class="request-card"><div class="request-top"><span class="service-icon ' + (r.kind === "fostering" ? "foster" : r.kind === "walking" ? "walk" : "") + '">' + kind.icon + '</span><div class="request-title"><strong>' + esc(r.petName || "Pet") + " · " + kind.label + '</strong><small>' + label + esc(provider ? r.ownerName || "Pet owner" : r.providerName || profileById(r.providerUid).name) + " · " + date + '</small></div><span class="status ' + esc(r.status) + '">' + esc(statusName(r.status)) + '</span></div><div class="request-details">' + esc(details) + (stayRecords ? '<br>' + stayRecords : "") + (r.sample ? ' <span class="tag">Walkthrough sample</span>' : "") + '</div>' + (actions ? '<div class="request-actions">' + actions + "</div>" : "") + "</article>";
}
function dashboardPage() {
  const reqs = state.requests;
  const active = reqs.filter(function (r) { return ["confirmed", "in-care", "active"].includes(r.status); }).length;
  const pending = reqs.filter(function (r) { return r.status === "pending"; }).length;
  const completed = reqs.filter(function (r) { return r.status === "completed"; }).length;
  const petRows = state.pets.map(function (p) {
    return '<div class="pet-row"><span class="pet-thumb">' + (p.species === "Cat" ? "🐈" : "🐕") + '</span><span><strong>' + esc(p.name) + '</strong><small>' + esc(p.species || "Pet") + " · " + esc(p.age || "Age not set") + "</small></span></div>";
  }).join("");
  const list = reqs.length ? reqs.map(requestCard).join("") : '<div class="empty"><div class="empty-icon">♡</div><strong>No care requests yet</strong><p>Start with a short stay, a foster placement or a walking request.</p><button class="btn btn-primary btn-small" data-action="request-open">Create a request</button></div>';
  const guest = firebaseEnabled && !state.user;
  const roleSelect = firebaseEnabled ? '<strong>' + esc(state.profile?.role || "Signed-in member") + '</strong>' : '<select data-role aria-label="Choose demo role">' + Object.entries(roleText).map(function (pair) { return '<option value="' + pair[0] + '" ' + (state.role === pair[0] ? "selected" : "") + '>' + pair[1] + "</option>"; }).join("") + "</select>";
  return '<main class="page"><div class="page-title-row"><div><span class="eyebrow">Your PetFoster space</span><h1 class="serif">A clearer view of care.</h1><p>Track boarding requests, foster placements and dog walks in their own workflows.</p></div><button class="btn btn-primary" data-action="request-open">＋ New care request</button></div>' +
    (!firebaseEnabled ? '<div class="dashboard-banner"><span>✦</span><div><strong>Interactive demo mode</strong>Sample records are fictional and stored in this browser only. Use the preview menu to try different roles.</div></div>' : "") +
    (guest ? '<div class="panel empty"><div class="empty-icon">↗</div><strong>Sign in to view your records</strong><p>Requests and care updates are private to the people involved.</p><button class="btn btn-primary btn-small" data-action="auth-open">Sign in</button></div>' :
    '<div class="role-row"><span>Current view</span>' + roleSelect + '<span class="form-help">' + (firebaseEnabled ? "Your account controls which actions are available." : "Switch roles to try each workflow.") + '</span></div><div class="stat-grid"><article class="stat-card"><span>Care requests</span><strong>' + reqs.length + '</strong><small>Across three services</small></article><article class="stat-card"><span>In progress</span><strong>' + active + '</strong><small>Confirmed or active care</small></article><article class="stat-card"><span>Awaiting response</span><strong>' + pending + '</strong><small>Requests to review</small></article><article class="stat-card"><span>Completed</span><strong>' + completed + '</strong><small>Care records closed</small></article></div><div class="dash-layout"><section class="panel"><div class="panel-head"><div><h2>Service requests</h2><p>Each service keeps its own status and care records.</p></div><button class="text-link" data-action="request-open">＋ Add</button></div><div class="request-list">' + list + '</div></section><aside><section class="panel side-panel"><h2>My pets</h2><p>Pet details help caregivers understand the request.</p>' + petRows + '<button class="btn btn-quiet btn-small" style="width:100%;margin-top:11px" data-action="pet-open">＋ Add a pet</button></section><section class="panel side-panel"><h2>Care agreements happen directly</h2><p>Owners and caregivers discuss terms and payment directly. The site does not take payments or keep payment receipts.</p></section></aside></div>') + "</main>";
}

function profilePage() {
  if (firebaseEnabled && !state.user) return '<main class="page"><div class="page-title-row"><div><span class="eyebrow">Your community listing</span><h1 class="serif">Tell people how you care.</h1><p>Sign in to manage your caregiver profile, availability and introduction video.</p></div></div><div class="panel empty"><div class="empty-icon">↗</div><strong>Sign in to edit your profile</strong><button class="btn btn-primary btn-small" data-action="auth-open">Sign in</button></div></main>';
  const p = state.profile || {};
  const services = p.services || [];
  const checks = Object.entries(SERVICE).map(function (pair) {
    return '<label class="check-label"><input type="checkbox" name="services" value="' + pair[0] + '" ' + (services.includes(pair[0]) ? "checked" : "") + '>' + pair[1].label + "</label>";
  }).join("");
  const tags = (p.tags || []).join(", ");
  const reviews = (p.recentReviews || []).map(function (review) {
    return '<div class="pet-row"><span class="pet-thumb">★</span><span><strong>' + esc(review.rating) + ' / 5 · ' + esc(review.ownerName || "Pet owner") + '</strong><small>' + esc(review.comment || "Caregiver review") + "</small></span></div>";
  }).join("");
  const introVideo = p.introUrl ? '<video controls preload="metadata" style="width:100%;max-height:190px;margin-top:12px;border-radius:10px;background:#25372a" src="' + esc(p.introUrl) + '"></video>' : "";
  return '<main class="page"><div class="page-title-row"><div><span class="eyebrow">Your community listing</span><h1 class="serif">Tell people how you care.</h1><p>Add the services, rates and availability you are comfortable discussing.</p></div></div>' +
    (!firebaseEnabled ? '<div class="dashboard-banner"><span>✦</span><div><strong>Demo profile editing</strong>Changes are stored in this browser. Add a Firebase project configuration for cloud profiles and media.</div></div>' : (!state.user ? '<div class="panel empty"><strong>Sign in to edit your caregiver profile</strong><button class="btn btn-primary btn-small" data-action="auth-open">Sign in</button></div>' : "")) +
    '<div class="profile-layout"><section class="profile-preview"><div class="profile-preview-cover"><div class="pet-doodle"><span class="pet-face"><i class="pet-eyes"></i><i class="pet-nose"></i><i class="pet-mouth"></i></span><span class="pet-paw"></span></div></div><div class="profile-preview-body"><span class="profile-avatar green">' + (p.profilePhotoUrl ? '<img src="' + esc(p.profilePhotoUrl) + '" alt="Profile photo">' : esc(p.initials || initials(p.name || "You"))) + '</span><h2>' + esc(p.name || "Your name") + '</h2><p>' + esc(p.title || "Care that fits your pet") + "<br>" + esc(p.city || "Sibu, Sarawak") + '</p><div class="card-tags">' + services.map(function (x) { return '<span class="tag">' + serviceName(x) + "</span>"; }).join("") + '</div><p style="margin-top:12px">' + esc(p.bio || "Your introduction will appear here.") + '</p><p style="margin-top:10px;color:#889189">Availability: ' + esc(p.availability || "Not set") + '</p>' + introVideo + '<div class="notice" style="margin-top:14px">A short intro clip or virtual home tour can help begin an informed conversation. It is not a verification or safety certification.</div><h3 style="margin:17px 0 5px;font-size:12px">Recent caregiver reviews</h3>' + (reviews || '<p>No reviews yet. Reviews can be added after a completed service.</p>') + '</div></section>' +
    '<form class="profile-edit" data-form="profile"><h2>Profile details</h2><p>Only share details you are comfortable displaying.</p><div class="form-grid"><div class="form-field"><label>Display name</label><input name="name" value="' + esc(p.name === "Your demo profile" ? "" : p.name || "") + '" placeholder="e.g. Melissa Wong" required></div><div class="form-field"><label>Area</label><input name="city" value="' + esc(p.city || "Sibu, Sarawak") + '" required></div><div class="form-field full"><label>Short heading</label><input name="title" maxlength="70" value="' + esc(p.title || "") + '" placeholder="A calm home for little paws"></div><div class="form-field full"><label>About your care</label><textarea name="bio" maxlength="420" placeholder="Describe your routine, experience and the pets you can support.">' + esc(p.bio || "") + '</textarea></div><div class="form-field full"><label>Services you can offer</label><div class="checkbox-row">' + checks + '</div></div><div class="form-field"><label>Home boarding rate (RM / night)</label><input name="rateBoarding" type="number" min="0" max="500" value="' + esc(p.rateBoarding || "") + '" placeholder="e.g. 24"><div class="form-help">A guide only. Agree the final terms directly.</div></div><div class="form-field"><label>Dog walking rate (RM / walk)</label><input name="rateWalking" type="number" min="0" max="500" value="' + esc(p.rateWalking || "") + '" placeholder="e.g. 18"></div><div class="form-field full"><label>Availability</label><input name="availability" value="' + esc(p.availability || "") + '" placeholder="e.g. Weekends and school holidays"></div><div class="form-field"><label>Calendar open from</label><input name="availableFrom" type="date" value="' + esc(p.availableFrom || "") + '"></div><div class="form-field"><label>Calendar open until</label><input name="availableTo" type="date" value="' + esc(p.availableTo || "") + '"></div><div class="form-field full"><label>Care details (separate with commas)</label><input name="tags" value="' + esc(tags) + '" placeholder="Small dogs, quiet home, photo updates"></div><div class="form-field full"><label>Profile photo</label><div class="media-box"><p>Optional image shown on your caregiver listing.</p><input type="file" name="profilePhoto" accept="image/*"></div></div><div class="form-field full"><label>Introduction video or virtual home tour</label><div class="media-box"><p>Choose one short video. Demo mode shows the filename only; cloud mode uploads to Firebase Storage.</p><input type="file" name="introVideo" accept="video/*"><div class="media-preview">' + (p.intro ? "Current video: " + esc(p.intro) : "No video added.") + '</div></div></div></div><div class="modal-actions"><button class="btn btn-primary" type="submit">Save profile</button></div></form></div></main>';
}

function hubPage() {
  const placements = state.requests.filter(function (r) { return r.kind === "fostering"; });
  const chosen = placements.find(function (r) { return r.id === state.selectedPlacement; }) || placements.find(function (r) { return r.status === "active"; }) || placements[0];
  if (!chosen) return '<main class="page"><div class="page-title-row"><div><span class="eyebrow">Long-term fostering</span><h1 class="serif">A shared space for care.</h1><p>Coordinate co-adopters, care updates and agreed milestones.</p></div><button class="btn btn-primary" data-action="request-open" data-kind="fostering">＋ New foster application</button></div><div class="panel empty"><div class="empty-icon">♡</div><strong>No fostering applications yet</strong><p>Start a foster application to open a placement hub.</p><button class="btn btn-primary btn-small" data-action="request-open" data-kind="fostering">Start an application</button></div></main>';
  state.selectedPlacement = chosen.id;
  const items = (chosen.milestones || []).map(function (x) { return Object.assign({ kind: "Milestone", title: x.title, note: x.note, date: x.dueDate || x.date || x.createdAt, author: x.author }, x); })
    .concat((chosen.updates || []).map(function (x) { return { kind: "Care update", title: x.health || "Daily update", note: x.text, date: x.date, author: x.author, media: x.media }; }))
    .sort(function (a, b) { return new Date(b.date || 0) - new Date(a.date || 0); });
  const timeline = items.length ? items.map(function (x) {
    const media = x.media && x.media.length ? '<div class="care-media">' + x.media.map(function (m) {
      if (m.url && String(m.type).startsWith("image/")) return '<img src="' + esc(m.url) + '" alt="Care update from ' + esc(x.author || "caregiver") + '" loading="lazy">';
      if (m.url && String(m.type).startsWith("video/")) return '<video controls preload="metadata" src="' + esc(m.url) + '"></video>';
      return '<span class="tag">' + esc(m.name) + "</span>";
    }).join("") + "</div>" : "";
    return '<div class="timeline-item"><span class="timeline-dot"></span><div><strong>' + esc(x.kind) + ": " + esc(x.title || "Placement update") + '</strong><small>' + esc(x.author || "Participant") + " · " + fmtDate(x.date) + '</small><p>' + esc(x.note || "Details not provided.") + media + "</p></div></div>";
  }).join("") : '<div class="empty"><p>No placement updates have been added.</p></div>';
  const buttons = placements.map(function (r) {
    return h('<button class="placement-option {{active}}" data-action="select-placement" data-id="{{id}}"><strong>{{pet}} · {{owner}}</strong><small>{{status}} · {{host}}</small></button>', {
      active: r.id === chosen.id ? "active" : "", id: esc(r.id), pet: esc(r.petName || "Pet"), owner: esc(r.ownerName || "Owner"), status: esc(statusName(r.status)), host: esc(r.providerName || "Caregiver")
    });
  }).join("");
  const co = (chosen.coAdopters || chosen.coAdopterEmails || []).join(", ");
  return '<main class="page"><div class="page-title-row"><div><span class="eyebrow">Long-term fostering</span><h1 class="serif">A shared space for care.</h1><p>Coordinate co-adopters, care updates and agreed placement milestones.</p></div><button class="btn btn-primary" data-action="request-open" data-kind="fostering">＋ New foster application</button></div>' +
    (!firebaseEnabled ? '<div class="dashboard-banner"><span>✦</span><div><strong>Demo foster hub</strong>Updates are local walkthrough data. An outcome is recorded only when participants agree it.</div></div>' : "") +
    '<div class="hub-grid"><section class="panel"><div class="panel-head"><div><h2>Foster placements</h2><p>Application and placement records</p></div></div><div class="placement-list">' + buttons + '</div></section><section class="panel hub-content"><div class="panel-head"><div><h2>' + esc(chosen.petName || "Foster pet") + ' · Placement updates</h2><p>' + esc(chosen.ownerName || "Owner") + " + " + esc(chosen.providerName || "Foster host") + (co ? " + " + esc(co) : "") + '</p></div><span class="status ' + esc(chosen.status) + '">' + esc(statusName(chosen.status)) + '</span></div><div class="timeline">' + timeline + '</div>' +
    '<div class="hub-form"><h3>Share a care update</h3><form data-form="update" data-id="' + esc(chosen.id) + '"><div class="form-field"><label>Daily note</label><textarea name="text" placeholder="How is your pet settling in?" required></textarea></div><div class="form-field"><label>Care status</label><select name="health"><option>Doing well</option><option>Settling in</option><option>Needs follow-up</option><option>Routine update</option></select></div><div class="form-field"><label>Photo or short video</label><input type="file" name="media" accept="image/*,video/*" multiple><div class="form-help">Choose up to 3 care-related items.</div></div><button class="btn btn-primary btn-small" type="submit">Post care update</button></form></div>' +
    '<div class="hub-form"><h3>Record an agreed milestone</h3><form data-form="milestone" data-id="' + esc(chosen.id) + '"><div class="form-grid"><div class="form-field"><label>Milestone</label><input name="title" placeholder="e.g. First week check-in" required></div><div class="form-field"><label>Planned date</label><input name="dueDate" type="date"></div><div class="form-field full"><label>Note for co-adopters</label><input name="note" placeholder="What should participants review?"></div><div class="form-field full"><label>Agreed placement outcome (optional)</label><select name="outcome"><option value="">No outcome recorded</option><option value="Reunification agreed">Reunification agreed by participants</option><option value="Foster-to-adopt agreed">Foster-to-adopt agreed by participants</option><option value="Placement continues">Placement continues</option><option value="Other outcome agreed">Other outcome agreed</option></select><div class="form-help">The tracker records the outcome selected by participants. It does not make placement decisions.</div></div></div><button class="btn btn-quiet btn-small" style="margin-top:10px" type="submit">Add milestone</button></form></div>' + '<div class="hub-form"><h3>Add a remote co-adopter</h3><form data-form="invite" data-id="' + esc(chosen.id) + '"><div class="form-field"><label>Registered account email</label><input name="email" type="email" placeholder="co-adopter@example.com" required><div class="form-help">The person must already have a PetFoster account to access this placement.</div></div><button class="btn btn-quiet btn-small" type="submit">Add co-adopter</button></form></div>' + '</section></div></main>';
}
function howPage() {
  return '<main class="page"><div class="page-title-row"><div><span class="eyebrow">How PetFoster works</span><h1 class="serif">Different care needs,<br>different workflows.</h1><p>PetFoster coordinates people and care information. Owners and caregivers agree care arrangements directly.</p></div><button class="btn btn-primary" data-view="explore">Explore caregivers →</button></div>' +
    '<div class="trust-grid"><article class="trust-card"><span class="trust-icon">⌂</span><h3>1. Short-term home boarding</h3><p>Search dates and availability, choose a host and send the pet routine. The host confirms or declines. Confirmed stays can record check-in, check-out and daily care notes.</p></article><article class="trust-card"><span class="trust-icon">♡</span><h3>2. Long-term fostering</h3><p>Submit a foster application with pet needs and placement details. Authorised participants share updates and milestones; the agreed outcome is recorded by the people involved.</p></article><article class="trust-card"><span class="trust-icon">↗</span><h3>3. Dog walking</h3><p>Select a walker and time, add pet and service details, receive confirmation and record completion. This flow is separate from boarding and fostering.</p></article></div>' +
    '<div class="section-head"><div><span class="eyebrow">Care before and during placement</span><h2 class="serif">What the profiles and logs support</h2></div></div><div class="trust-grid"><article class="trust-card"><span class="trust-icon">◉</span><h3>Async introduction</h3><p>A caregiver may share a short introduction clip or virtual home tour for initial conversation.</p></article><article class="trust-card"><span class="trust-icon">▤</span><h3>Daily digital logs</h3><p>Caregivers can add health status, a short note, photo or video for authorised participants.</p></article><article class="trust-card"><span class="trust-icon">☷</span><h3>Caregiver profiles</h3><p>Profiles can describe services, rates, availability and reviews. Owners can share pet care needs and schedules.</p></article></div>' +
    '<div class="panel" style="padding:20px;margin-top:20px"><span class="eyebrow">Scope and boundaries</span><p style="max-width:850px;color:#69756c;font-size:12px;line-height:1.8">This website does not process payments or store payment receipts. Service terms and payment are discussed directly. The prototype does not provide veterinary diagnosis, emergency response, identity verification or live GPS tracking. Demo records are fictional.</p></div></main>';
}
function footerMarkup() {
  return '<footer class="footer"><div class="footer-inner"><div><strong>PetFoster</strong> · A student project prototype</div><div class="footer-note">Care arrangements and payments are agreed directly between participants. No online payment or receipt logging is provided. Demo records are fictional.</div></div></footer>';
}

function requestFields(kind) {
  const opts = state.pets.map(function (p) { return '<option value="' + esc(p.name) + '">' + esc(p.name) + " · " + esc(p.species || "Pet") + "</option>"; }).join("");
  const pet = opts ? '<select name="petName" required>' + opts + "</select>" : '<input name="petName" placeholder="Pet name" required>';
  if (kind === "fostering") return '<div class="form-grid"><div class="form-field"><label>Pet</label>' + pet + '</div><div class="form-field"><label>Estimated placement length</label><input name="placementLength" placeholder="e.g. 1–3 months"></div><div class="form-field full"><label>Pet needs</label><textarea name="careNeeds" placeholder="Routine, diet, behaviour and care needs." required></textarea></div><div class="form-field full"><label>Placement details</label><textarea name="placementDetails" placeholder="Care priorities and temporary arrangement." required></textarea></div><div class="form-field full"><label>Remote co-adopter account emails (optional)</label><input name="coAdopters" placeholder="Registered account emails, separated by commas"><div class="form-help">Invitees need a PetFoster account to access the shared placement.</div></div></div>';
  if (kind === "walking") return '<div class="form-grid"><div class="form-field"><label>Walk date</label><input name="walkDate" type="date" min="' + plusDays(1) + '" required></div><div class="form-field"><label>Walk time</label><input name="walkTime" type="time" required></div><div class="form-field"><label>Pet</label>' + pet + '</div><div class="form-field"><label>Walk duration</label><select name="duration"><option>20 minutes</option><option selected>30 minutes</option><option>45 minutes</option><option>60 minutes</option></select></div><div class="form-field full"><label>Service details and walking instructions</label><textarea name="careNotes" placeholder="Harness, pace, route preferences and care needs." required></textarea></div></div>';
  return '<div class="form-grid"><div class="form-field"><label>Check-in date</label><input name="startDate" type="date" min="' + plusDays(1) + '" required></div><div class="form-field"><label>Check-out date</label><input name="endDate" type="date" min="' + plusDays(1) + '" required></div><div class="form-field"><label>Pet</label>' + pet + '</div><div class="form-field"><label>Number of pets</label><input name="petCount" type="number" min="1" max="5" value="1" required></div><div class="form-field full"><label>Care needs and routine</label><textarea name="careNotes" placeholder="Meals, exercise, medication reminders and comfort items." required></textarea></div><div class="form-field full"><label>Pre-boarding checklist</label><div class="checkbox-row"><label class="check-label"><input type="checkbox" name="checklist" value="Food and supplies">Food and supplies ready</label><label class="check-label"><input type="checkbox" name="checklist" value="Routine shared">Routine shared</label><label class="check-label"><input type="checkbox" name="checklist" value="Contact discussed">Contact discussed</label></div></div></div>';
}
function requestModal() {
  const kind = state.modalKind || "boarding";
  const provider = state.modalProvider ? profileById(state.modalProvider) : null;
  const providers = state.profiles.filter(function (p) { return (p.services || []).includes(kind); }).map(function (p) {
    return '<option value="' + esc(p.id) + '" data-from="' + esc(p.availableFrom || "") + '" data-to="' + esc(p.availableTo || "") + '" ' + (provider && provider.id === p.id ? "selected" : "") + '>' + esc(p.name) + " · " + esc(p.city || "") + "</option>";
  }).join("");
  const kinds = Object.entries(SERVICE).map(function (pair) {
    return '<option value="' + pair[0] + '" ' + (kind === pair[0] ? "selected" : "") + ">" + pair[1].label + "</option>";
  }).join("");
  return '<div class="modal-backdrop" data-action="backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>' + (kind === "fostering" ? "Foster-to-care application" : kind === "walking" ? "Dog-walking request" : "Home-boarding request") + '</h2><button class="modal-close" data-action="modal-close" aria-label="Close">×</button></div><form class="modal-body" data-form="request"><p class="modal-intro">' + (provider ? "Request care from <strong>" + esc(provider.name) + "</strong>." : "Choose a caregiver and describe the care your pet needs.") + " The request awaits confirmation; it is not a payment or confirmed booking.</p><div class=\"form-grid\"><div class=\"form-field\"><label>Care workflow</label><select name=\"kind\" data-kind-select>" + kinds + '</select></div><div class="form-field"><label>Caregiver</label><select name="providerId" required><option value="">Select a caregiver</option>' + providers + "</select></div></div><div id=\"request-extra-fields\" style=\"margin-top:15px\">" + requestFields(kind) + '</div><div class="notice" style="margin-top:14px">Service terms and payments are agreed directly. PetFoster does not process payments or store payment receipts.</div><div class="modal-actions"><button class="btn btn-quiet" type="button" data-action="modal-close">Cancel</button><button class="btn btn-primary" type="submit">Send request</button></div></form></section></div>';
}
function petModal() {
  return '<div class="modal-backdrop" data-action="backdrop"><section class="modal small" role="dialog" aria-modal="true"><div class="modal-head"><h2>Add a pet profile</h2><button class="modal-close" data-action="modal-close">×</button></div><form class="modal-body" data-form="pet"><p class="modal-intro">Add only details needed to coordinate care.</p><div class="form-grid"><div class="form-field"><label>Pet name</label><input name="name" required></div><div class="form-field"><label>Species</label><select name="species"><option>Dog</option><option>Cat</option><option>Other</option></select></div><div class="form-field"><label>Age</label><input name="age" placeholder="e.g. 3 years"></div><div class="form-field full"><label>Care notes</label><textarea name="notes" placeholder="Routine, comfort items and care needs."></textarea></div></div><div class="modal-actions"><button class="btn btn-quiet" type="button" data-action="modal-close">Cancel</button><button class="btn btn-primary" type="submit">Save pet</button></div></form></section></div>';
}
function authModal() {
  const signup = state.authMode === "signup";
  return '<div class="modal-backdrop" data-action="backdrop"><section class="modal small" role="dialog" aria-modal="true"><div class="modal-head"><h2>' + (signup ? "Create a PetFoster account" : "Welcome back") + '</h2><button class="modal-close" data-action="modal-close">×</button></div><form class="modal-body" data-form="auth"><p class="modal-intro">' + (firebaseEnabled ? "Sign in to save your records to your Firebase project." : "Demo access stores information in this browser only.") + '</p><div class="form-grid">' + (signup ? '<div class="form-field full"><label>Display name</label><input name="name" autocomplete="name" required></div>' : "") + '<div class="form-field full"><label>Email</label><input name="email" type="email" autocomplete="email" required></div><div class="form-field full"><label>Password</label><input name="password" type="password" minlength="6" required></div></div>' + (firebaseEnabled ? '<button class="btn btn-google" type="button" data-action="google-signin"><span class="google-mark" aria-hidden="true">G</span>Continue with Google</button><div class="auth-divider"><span>or</span></div>' : "") + '<div class="modal-actions" style="justify-content:space-between"><button class="btn btn-plain btn-small" type="button" data-action="auth-toggle">' + (signup ? "I already have an account" : "Create account") + '</button><button class="btn btn-primary" type="submit">' + (signup ? "Create account" : "Sign in") + "</button></div></form></section></div>";
}
function updateModal(id) {
  const r = state.requests.find(function (x) { return x.id === id; });
  if (!r) return "";
  return '<div class="modal-backdrop" data-action="backdrop"><section class="modal small" role="dialog" aria-modal="true"><div class="modal-head"><h2>Add a care update</h2><button class="modal-close" data-action="modal-close">×</button></div><form class="modal-body" data-form="update" data-id="' + esc(id) + '"><p class="modal-intro">Add a short care note for ' + esc(r.petName || "the pet") + ' and attach optional media.</p><div class="form-field"><label>Care update</label><textarea name="text" placeholder="What happened during this care session?" required></textarea></div><div class="form-field" style="margin-top:12px"><label>Health / care status</label><select name="health"><option>Doing well</option><option>Settling in</option><option>Needs follow-up</option><option>Routine update</option><option>Walk completed</option></select></div><div class="form-field" style="margin-top:12px"><label>Photo or short video</label><input type="file" name="media" accept="image/*,video/*" multiple></div><div class="modal-actions"><button class="btn btn-quiet" type="button" data-action="modal-close">Cancel</button><button class="btn btn-primary" type="submit">Share update</button></div></form></section></div>';
}
function completionModal(id) {
  const r = state.requests.find(function (x) { return x.id === id; });
  if (!r) return "";
  return '<div class="modal-backdrop" data-action="backdrop"><section class="modal small" role="dialog" aria-modal="true"><div class="modal-head"><h2>Complete the walk</h2><button class="modal-close" data-action="modal-close">×</button></div><form class="modal-body" data-form="complete" data-id="' + esc(id) + '"><p class="modal-intro">Add a brief care update for ' + esc(r.petName || "the pet") + '. This note will be saved with the completed walking request.</p><div class="form-field"><label>Walk completion update</label><textarea name="text" placeholder="How did the walk go?" required></textarea></div><div class="form-field" style="margin-top:12px"><label>Care status</label><select name="health"><option>Walk completed</option><option>Doing well</option><option>Needs follow-up</option></select></div><div class="modal-actions"><button class="btn btn-quiet" type="button" data-action="modal-close">Cancel</button><button class="btn btn-primary" type="submit">Save update and complete</button></div></form></section></div>';
}
function careUpdatesModal(id) {
  const r = state.requests.find(function (x) { return x.id === id; });
  if (!r) return "";
  const items = r.updates || [];
  const rows = items.length ? items.map(function (item) {
    const media = (item.media || []).map(function (file) {
      if (file.url && String(file.type).startsWith("image/")) return '<img src="' + esc(file.url) + '" alt="Care update photo" loading="lazy">';
      if (file.url && String(file.type).startsWith("video/")) return '<video controls preload="metadata" src="' + esc(file.url) + '"></video>';
      return '<span class="tag">' + esc(file.name) + '</span>';
    }).join("");
    return '<div class="timeline-item"><span class="timeline-dot"></span><div><strong>' + esc(item.health || "Care update") + '</strong><small>' + esc(item.author || "Participant") + " · " + fmtDateTime(item.date || item.createdAt) + '</small><p>' + esc(item.text || "") + '</p><div class="care-media">' + media + '</div></div></div>';
  }).join("") : '<div class="empty"><p>No care updates yet.</p></div>';
  return '<div class="modal-backdrop" data-action="backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>' + esc(r.petName || "Pet") + ' · Care updates</h2><button class="modal-close" data-action="modal-close">×</button></div><div class="modal-body"><div class="timeline">' + rows + '</div></div></section></div>';
}
function reviewModal(id) {
  const r = state.requests.find(function (x) { return x.id === id; });
  if (!r) return "";
  return '<div class="modal-backdrop" data-action="backdrop"><section class="modal small" role="dialog" aria-modal="true"><div class="modal-head"><h2>Review your caregiver</h2><button class="modal-close" data-action="modal-close">×</button></div><form class="modal-body" data-form="review" data-id="' + esc(id) + '"><p class="modal-intro">Share brief feedback about the completed service with ' + esc(r.providerName || "your caregiver") + '.</p><div class="form-field"><label>Rating</label><select name="rating" required><option value="">Choose a rating</option><option value="5">5 · Excellent</option><option value="4">4 · Good</option><option value="3">3 · Okay</option><option value="2">2 · Needs improvement</option><option value="1">1 · Poor</option></select></div><div class="form-field" style="margin-top:12px"><label>Comment (optional)</label><textarea name="comment" maxlength="700" placeholder="What did you appreciate about the care?" ></textarea></div><div class="modal-actions"><button class="btn btn-quiet" type="button" data-action="modal-close">Cancel</button><button class="btn btn-primary" type="submit">Submit review</button></div></form></section></div>';
}
function viewMarkup() {
  const body = state.view === "dashboard" ? dashboardPage() : state.view === "profile" ? profilePage() : state.view === "hub" ? hubPage() : state.view === "how" ? howPage() : explorePage();
  const modal = state.modal === "request" ? requestModal() : state.modal === "pet" ? petModal() : state.modal === "auth" ? authModal() : state.modal === "update" ? updateModal(state.modalId) : state.modal === "complete" ? completionModal(state.modalId) : state.modal === "updates" ? careUpdatesModal(state.modalId) : state.modal === "review" ? reviewModal(state.modalId) : state.modal === "intro" ? '<div class="modal-backdrop" data-action="backdrop"><section class="modal small" role="dialog" aria-modal="true"><div class="modal-head"><h2>Caregiver introduction</h2><button class="modal-close" data-action="modal-close">×</button></div><div class="modal-body"><video controls autoplay style="width:100%;border-radius:12px;background:#24372b" src="' + esc(state.introUrl) + '"></video></div></section></div>' : "";
  return '<div class="shell">' + navMarkup() + body + footerMarkup() + modal + "</div>";
}
function render() { app.innerHTML = viewMarkup(); }
async function refresh() {
  const load = async function (name, getter, fallback) {
    try { return await getter(); }
    catch (error) { console.error("Firebase refresh failed at " + name + ":", error); showToast("Could not load " + name + " from Firebase."); return fallback; }
  };
  state.user = await load("account", function () { return backend.getUser(); }, null);
  state.profiles = await load("caregiver profiles", function () { return backend.getProfiles(); }, []);
  state.requests = await load("care requests", function () { return backend.getRequests(); }, []);
  state.pets = await load("pet profiles", function () { return backend.getPets(); }, []);
  state.profile = await load("your profile", function () { return backend.getProfile(); }, null);
  render();
}
function applyCalendarBounds() {
  const select = document.querySelector('[name="providerId"]');
  const start = document.querySelector('[name="startDate"]');
  const end = document.querySelector('[name="endDate"]');
  if (!select || !start || !end) return;
  const option = select.selectedOptions[0];
  start.min = option && option.dataset.from ? option.dataset.from : plusDays(1);
  end.min = option && option.dataset.from ? option.dataset.from : plusDays(1);
  start.max = option && option.dataset.to ? option.dataset.to : "";
  end.max = option && option.dataset.to ? option.dataset.to : "";
}
function openModal(name, extras) { state.modal = name; Object.assign(state, extras || {}); render(); applyCalendarBounds(); }
function valuesOf(form) {
  const result = {};
  for (const [k, v] of new FormData(form).entries()) {
    if (v instanceof File) continue;
    if (result[k] !== undefined) result[k] = [].concat(result[k], v); else result[k] = v;
  }
  return result;
}
async function changeStatus(id, next) {
  const r = state.requests.find(function (x) { return x.id === id; });
  if (!r) return;
  try {
    await backend.changeStatus(r, next);
    showToast(next === "in-care" ? "Check-in recorded." : next === "completed" && r.kind === "boarding" ? "Check-out recorded." : "Request marked " + statusName(next) + ".");
    await refresh();
  } catch (error) { showToast(error.message || "Unable to update the request."); }
}
async function submit(form, type) {
  const v = valuesOf(form);
  try {
    if (type === "search") { state.query = v.query || ""; state.service = v.service || "all"; state.view = "explore"; render(); return; }
    if (type === "request") {
      const provider = state.profiles.find(function (p) { return p.id === v.providerId; });
      if (!provider) { showToast("Choose a caregiver for this request."); return; }
      const kind = v.kind, extra = {};
      if (kind === "boarding") {
        if (new Date(v.endDate) <= new Date(v.startDate)) { showToast("Check-out must be after check-in."); return; }
        Object.assign(extra, { startDate: v.startDate, endDate: v.endDate, petCount: Number(v.petCount || 1), checklist: Array.isArray(v.checklist) ? v.checklist : (v.checklist ? [v.checklist] : []), careNotes: v.careNotes });
      } else if (kind === "fostering") {
        Object.assign(extra, { placementLength: v.placementLength, careNeeds: v.careNeeds, placementDetails: v.placementDetails, coAdopters: v.coAdopters ? v.coAdopters.split(",").map(function (x) { return x.trim(); }).filter(Boolean) : [] });
      } else Object.assign(extra, { walkDate: v.walkDate, walkTime: v.walkTime, duration: v.duration, careNotes: v.careNotes });
      await backend.createRequest(kind, Object.assign(extra, { petName: v.petName }), provider);
      state.modal = ""; state.view = "dashboard"; await refresh(); showToast("Request sent. It is waiting for the caregiver\'s response."); return;
    }
    if (type === "pet") { await backend.createPet(v); state.modal = ""; await refresh(); showToast("Pet profile saved."); return; }
    if (type === "auth") {
      if (state.authMode === "signup") await backend.signUp(v.name, v.email, v.password); else await backend.signIn(v.email, v.password);
      state.modal = ""; state.view = "dashboard"; await refresh(); showToast("You are signed in."); return;
    }
    if (type === "profile") {
      const p = Object.assign({}, v, {
        services: Array.from(form.querySelectorAll('[name="services"]:checked')).map(function (x) { return x.value; }),
        tags: (v.tags || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean),
        rateBoarding: Number(v.rateBoarding) || 0, rateWalking: Number(v.rateWalking) || 0
      });
      if (p.availableFrom && p.availableTo && p.availableTo < p.availableFrom) { showToast("The calendar end date must be on or after the start date."); return; }
      const photo = form.querySelector('[name="profilePhoto"]')?.files?.[0];
      if (photo) {
        if (!photo.type.startsWith("image/") || photo.size > 8 * 1024 * 1024) { showToast("Choose one profile photo under 8 MB."); return; }
        const uploadedPhoto = await backend.uploadProfilePhoto(photo);
        p.profilePhotoName = uploadedPhoto.name;
        if (uploadedPhoto.path) p.profilePhotoPath = uploadedPhoto.path;
        if (uploadedPhoto.url) p.profilePhotoUrl = uploadedPhoto.url;
      }
      const file = form.querySelector('[name="introVideo"]')?.files?.[0];
      if (file) {
        if (!file.type.startsWith("video/") || file.size > 60 * 1024 * 1024) { showToast("Choose one video up to 60 MB."); return; }
        const uploaded = await backend.uploadIntro(file);
        p.intro = uploaded.name;
        if (uploaded.path) p.introPath = uploaded.path;
        if (uploaded.url) p.introUrl = uploaded.url;
      }
      await backend.saveProfile(p); await refresh(); showToast("Caregiver profile saved."); return;
    }
    if (type === "update") {
      const r = state.requests.find(function (x) { return x.id === form.dataset.id; });
      const files = Array.from(form.querySelector('[name="media"]')?.files || []);
      if (files.length > 3) { showToast("Please choose no more than 3 files."); return; }
      if (files.some(function (f) { return !(f.type.startsWith("image/") || f.type.startsWith("video/")) || f.size > 25 * 1024 * 1024; })) { showToast("Each photo or video must be under 25 MB."); return; }
      await backend.addUpdate(r, { text: v.text, health: v.health, files: files });
      state.modal = ""; await refresh(); showToast("Care update shared."); return;
    }
    if (type === "milestone") {
      const r = state.requests.find(function (x) { return x.id === form.dataset.id; });
      await backend.addMilestone(r, v); await refresh(); showToast("Milestone added to the placement timeline.");
    }
    if (type === "complete") {
      const r = state.requests.find(function (x) { return x.id === form.dataset.id; });
      await backend.addUpdate(r, { text: v.text, health: v.health || "Walk completed", files: [] });
      await backend.changeStatus(r, "completed"); state.modal = ""; await refresh(); showToast("Walk completion and care update saved.");
    }
    if (type === "review") {
      const r = state.requests.find(function (x) { return x.id === form.dataset.id; });
      await backend.addReview(r, v); state.modal = ""; await refresh(); showToast("Thank you. Your review was added to the caregiver profile.");
    }
    if (type === "invite") {
      const r = state.requests.find(function (x) { return x.id === form.dataset.id; });
      await backend.addCoAdopter(r, v.email.trim().toLowerCase()); await refresh(); showToast("Co-adopter added to this placement.");
    }
  } catch (error) { console.error(error); showToast(error.message || "Something went wrong."); }
}

document.addEventListener("click", async function (event) {
  if (state.accountMenuOpen && !event.target.closest(".account-control")) { state.accountMenuOpen = false; render(); }
  const view = event.target.closest("[data-view]");
  if (view) { state.view = view.dataset.view; state.modal = ""; render(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  const filter = event.target.closest("[data-service]");
  if (filter) { state.service = filter.dataset.service; state.view = "explore"; render(); return; }
  const el = event.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  if (action === "account-menu") { state.accountMenuOpen = !state.accountMenuOpen; render(); return; }
  if (action === "menu") { document.querySelector("#main-nav")?.classList.toggle("open"); return; }
  if (action === "modal-close" || (action === "backdrop" && event.target === el)) { state.modal = ""; render(); return; }
  if (action === "auth-open") { state.authMode = "signin"; openModal("auth"); return; }
  if (action === "auth-toggle") { state.authMode = state.authMode === "signin" ? "signup" : "signin"; render(); return; }
  if (action === "google-signin") {
    try { await backend.signInWithGoogle(); state.modal = ""; await refresh(); showToast("Signed in with Google."); }
    catch (error) { console.error(error); showToast(error.message || "Google sign-in failed."); }
    return;
  }
  if (action === "signout") { state.accountMenuOpen = false; await backend.signOut(); await refresh(); showToast("Signed out."); return; }
  if (action === "change-account") {
    state.accountMenuOpen = false;
    render();
    try { await backend.signInWithGoogle(); await refresh(); showToast("Switched Google account."); }
    catch (error) { console.error(error); showToast(error.message || "Could not switch Google account."); }
    return;
  }
  if (action === "request") { if (firebaseEnabled && !state.user) { state.authMode = "signin"; openModal("auth"); return; } openModal("request", { modalKind: el.dataset.kind, modalProvider: el.dataset.provider }); return; }
  if (action === "request-open") { if (firebaseEnabled && !state.user) { state.authMode = "signin"; openModal("auth"); return; } openModal("request", { modalKind: el.dataset.kind || (state.service !== "all" ? state.service : "boarding"), modalProvider: "" }); return; }
  if (action === "pet-open") { openModal("pet"); return; }
  if (action === "status") { await changeStatus(el.dataset.id, el.dataset.next); return; }
  if (action === "walk-complete") { openModal("complete", { modalId: el.dataset.id }); return; }
  if (action === "update") { openModal("update", { modalId: el.dataset.id }); return; }
  if (action === "view-updates") { openModal("updates", { modalId: el.dataset.id }); return; }
  if (action === "review") { openModal("review", { modalId: el.dataset.id }); return; }
  if (action === "intro") { openModal("intro", { introUrl: el.dataset.url }); return; }
  if (action === "select-placement") { state.selectedPlacement = el.dataset.id; state.view = "hub"; render(); return; }
  if (action === "clear-search") { state.query = ""; state.service = "all"; render(); return; }
  if (action === "favorite") { el.textContent = el.textContent === "♡" ? "♥" : "♡"; }
});
document.addEventListener("change", async function (event) {
  if (event.target.matches("[data-role]")) { state.role = event.target.value; await refresh(); }
  if (event.target.matches("[data-kind-select]")) {
    state.modalKind = event.target.value;
    const box = document.querySelector("#request-extra-fields");
    if (box) box.innerHTML = requestFields(state.modalKind);
    const pselect = document.querySelector('[name="providerId"]');
    if (pselect) {
      const options = state.profiles.filter(function (p) { return (p.services || []).includes(state.modalKind); });
      pselect.innerHTML = '<option value="">Select a caregiver</option>' + options.map(function (p) { return '<option value="' + esc(p.id) + '" data-from="' + esc(p.availableFrom || "") + '" data-to="' + esc(p.availableTo || "") + '">' + esc(p.name) + " · " + esc(p.city || "") + "</option>"; }).join("");
    }
    applyCalendarBounds();
  }
  if (event.target.matches('[name="providerId"]')) applyCalendarBounds();
});
document.addEventListener("submit", async function (event) {
  const form = event.target.closest("[data-form]");
  if (!form) return;
  event.preventDefault(); await submit(form, form.dataset.form);
});

async function initialize() {
  app.innerHTML = '<div class="loading"><div><div class="spinner"></div>Opening PetFoster…</div></div>';
  if (firebaseEnabled) {
    try {
      const module = await import("./firebase-backend.js?v=account-menu-1");
      backend = await module.createFirebaseBackend(firebaseConfig);
    } catch (error) { console.error(error); showToast("Cloud connection could not start. Check the Firebase configuration."); }
  }
  await refresh();
}
initialize();
