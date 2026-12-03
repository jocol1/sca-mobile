# SCA Standalone Full Module Plan

> **For agentic workers:** Execute inline (executing-plans). Checkbox tasks below.

**Goal:** Standalone Expo SCA app with 6 CRM-like nav sections, own Supabase DB, zero CRM coupling.

**Architecture:** Expo Router tabs + brand-leaf chrome. Extend `sca_dossiers` with `stage` (source|smart). New tables: meetings, message threads/messages, user_settings. All RLS by owner_id.

**Tech Stack:** Expo 58, expo-router tabs, Supabase, React Query, lucide-react-native

**Spec:** User-approved design — separate app/DB, UI like CRM rail (Dashboard, Contact Source, Smart Contact, Lịch gặp gỡ, Tin nhắn, Cài đặt)

## Global Constraints
- No imports from real-estate-crm
- No TN branding; Smart Contact brand-leaf green
- Passwords/auth already on SCA Supabase project cwzjzblkjbnzyywxowgw

## Tasks
- [ ] Migration stage + meetings + messages + settings
- [ ] Theme brand-leaf + ModuleNav shell
- [ ] Six tab screens wired; people becomes Smart Contact tab
- [ ] Data helpers + dashboard stats
- [ ] db push + release APK
