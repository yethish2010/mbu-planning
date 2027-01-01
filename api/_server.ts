import express from "express";
import fs from "fs";
import path, { dirname } from "path";
import { fileURLToPath } from "url";
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import net from "net";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import * as mammoth from "mammoth";
import { createDatabaseClient, type DatabaseClient, type DatabaseDialect } from "./_db.ts";
import { allocationDatePredicates, assignmentCalendarDate, findNextRecordedWindow, findRecordedFreeSlots, getRecordedBusySlots, isPastCampusWindow } from "./_availability.ts";
import { ensureReservationGuard } from "./_reservationGuard.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

dotenv.config();

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const JWT_SECRET = process.env.JWT_SECRET || "smart-campus-secret-key";
const AUTH_TOKEN_EXPIRY = process.env.AUTH_TOKEN_EXPIRY || "7d";
const AUTH_TOKEN_RENEWAL_GRACE_SECONDS = 24 * 60 * 60;
const AUTH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const isProduction = process.env.NODE_ENV === "production";
const isVercelRuntime = process.env.VERCEL === "1";
const defaultDatabasePath = isVercelRuntime
  ? path.join("/tmp", "campus.db")
  : path.join(process.cwd(), "campus.db");
const databasePath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : defaultDatabasePath;
const rawDatabaseProvider = process.env.DATABASE_PROVIDER || "";
const rawDatabaseUrl = process.env.DATABASE_URL || "";
// On Vercel, a localhost/127.0.0.1 DATABASE_URL can never connect. Fall back to SQLite.
const isLocalhostDatabaseUrl = /localhost|127\.0\.0\.1/.test(rawDatabaseUrl);
const databaseProvider = (isVercelRuntime && isLocalhostDatabaseUrl) ? "" : rawDatabaseProvider;
const databaseUrl = (isVercelRuntime && isLocalhostDatabaseUrl) ? "" : rawDatabaseUrl;
const APP_TIME_ZONE = process.env.APP_TIMEZONE || "Asia/Kolkata";
const uploadsRoot = isVercelRuntime
  ? path.join("/tmp", "uploads")
  : path.join(projectRoot, "uploads");
const cameraStreamRoot = isVercelRuntime
  ? path.join("/tmp", "camera-streams")
  : path.join(projectRoot, "camera-streams");
const facultyCvUploadDir = path.join(uploadsRoot, "faculty-cv");
const facultyPhotoUploadDir = path.join(uploadsRoot, "faculty-photos");
const normalizeOrigin = (value?: string | null) => {
  const trimmed = value?.trim();
  if (!trimmed) return "";

  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed.replace(/\/+$/, "");
  }
};
const allowedOrigins = new Set(
  [
    process.env.FRONTEND_ORIGIN,
    process.env.APP_URL,
    "https://yethish2010.github.io",
    "http://localhost:5173",
    "http://localhost:3000",
  ]
    .map(normalizeOrigin)
    .filter(Boolean)
);

type ModuleLoadTelemetryRecord = {
  module: string;
  phase: string;
  durationMs: number;
  itemCount: number;
  createdAt: string;
  userRole?: string;
};

const moduleLoadTelemetry: ModuleLoadTelemetryRecord[] = [];
const MAX_MODULE_LOAD_TELEMETRY = 250;

const normalizeRoleKey = (value: any) =>
  value?.toString().trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ") || "";
const ROLE_CANONICAL_LABELS = new Map<string, string>([
  ["administrator", "Administrator"],
  ["admin", "Admin"],
  ["master admin", "Master Admin"],
  ["vice chancellor", "Vice Chancellor"],
  ["pro chancellor", "Pro-Chancellor"],
  ["registrar", "Registrar"],
  ["dean", "Dean"],
  ["dean (p&m)", "Dean (P&M)"],
  ["dean (p & m)", "Dean (P&M)"],
  ["deputy", "Deputy"],
  ["deputy dean (p&m)", "Deputy Dean (P&M)"],
  ["deputy dean (p & m)", "Deputy Dean (P&M)"],
  ["hod", "HOD"],
  ["timetable coordinator", "Timetable Coordinator"],
  ["time table coordinator", "Timetable Coordinator"],
  ["event coordinator", "Event Coordinator"],
  ["faculty", "Faculty"],
  ["maintenance staff", "Maintenance Staff"],
  ["infrastructure manager", "Infrastructure Manager"],
]);
const normalizeRoleLabel = (value: any) => {
  const trimmed = value?.toString().trim() || "";
  if (!trimmed) return "";
  return ROLE_CANONICAL_LABELS.get(normalizeRoleKey(trimmed)) || trimmed;
};
const buildRoleSet = (roles: string[]) => new Set(roles.map(role => normalizeRoleLabel(role)));

const ADMIN_ROLE_VALUES = buildRoleSet(["Administrator", "Admin", "Master Admin"]);
const EXECUTIVE_VIEW_ROLE_VALUES = buildRoleSet(["Vice Chancellor", "Pro-Chancellor", "Registrar"]);
const GLOBAL_SCOPE_ROLE_VALUES = buildRoleSet([
  "Administrator",
  "Admin",
  "Master Admin",
  "Vice Chancellor",
  "Pro-Chancellor",
  "Registrar",
  "Dean (P&M)",
  "Deputy Dean (P&M)",
]);
const SCHOOL_SCOPE_ROLE_VALUES = buildRoleSet(["Dean"]);
const DEPARTMENT_SCOPE_ROLE_VALUES = buildRoleSet(["HOD", "Timetable Coordinator", "Faculty", "Event Coordinator"]);

const isAdminRole = (role: any) => ADMIN_ROLE_VALUES.has(normalizeRoleLabel(role));
const isExecutiveViewRole = (role: any) => EXECUTIVE_VIEW_ROLE_VALUES.has(normalizeRoleLabel(role));
const USER_ROLE_OPTIONS = [
  "Administrator",
  "Admin",
  "Master Admin",
  "Vice Chancellor",
  "Pro-Chancellor",
  "Registrar",
  "Chancellor",
  "Deputy Vice Chancellor",
  "Provost",
  "Deputy Provost",
  "Deputy Registrar",
  "Assistant Registrar",
  "Director",
  "Deputy Director",
  "Joint Director",
  "Assistant Director",
  "Chief Executive Officer",
  "Chief Operating Officer",
  "Chief Financial Officer",
  "Dean",
  "Dean (P&M)",
  "Deputy",
  "Deputy Dean (P&M)",
  "Associate Dean",
  "Assistant Dean",
  "HOD",
  "Deputy HOD",
  "Program Chair",
  "Program Coordinator",
  "Academic Coordinator",
  "Curriculum Coordinator",
  "Timetable Coordinator",
  "Event Coordinator",
  "Faculty",
  "Professor",
  "Associate Professor",
  "Assistant Professor",
  "Visiting Faculty",
  "Adjunct Faculty",
  "Guest Faculty",
  "Research Professor",
  "Research Associate",
  "Postdoctoral Fellow",
  "PhD Scholar",
  "Project Fellow",
  "Teaching Assistant",
  "Lab Instructor",
  "Lab Assistant",
  "Lab Technician",
  "Controller of Examinations",
  "Deputy Controller of Examinations",
  "Assistant Controller of Examinations",
  "Examination Officer",
  "Examination Cell Staff",
  "Admissions Director",
  "Admissions Officer",
  "Admissions Counsellor",
  "Admissions Executive",
  "Scholarship Officer",
  "PAT Director",
  "Placement Director",
  "Training Director",
  "Placement Officer",
  "Training Officer",
  "Placement Coordinator",
  "Training Coordinator",
  "Corporate Relations Officer",
  "Internship Coordinator",
  "Career Guidance Officer",
  "Alumni Relations Officer",
  "Alumni Coordinator",
  "Dean of Student Affairs",
  "Deputy Dean of Student Affairs",
  "Student Welfare Officer",
  "Student Activities Coordinator",
  "NSS Programme Officer",
  "NCC Officer",
  "Sports Director",
  "Sports Officer",
  "Cultural Coordinator",
  "Student Counsellor",
  "Grievance Officer",
  "Anti-Ragging Officer",
  "Women Welfare Officer",
  "PwD Support Officer",
  "Finance Officer",
  "Accounts Officer",
  "Accounts Manager",
  "Accountant",
  "Internal Auditor",
  "HR Director",
  "HR Manager",
  "HR Officer",
  "HR Executive",
  "Recruitment Officer",
  "Payroll Officer",
  "Administrative Officer",
  "Office Superintendent",
  "Office Assistant",
  "Personal Assistant",
  "Executive Assistant",
  "Receptionist",
  "Maintenance Staff",
  "Infrastructure Manager",
  "Estate Officer",
  "Facility Manager",
  "Maintenance Manager",
  "Maintenance Supervisor",
  "Electrical Engineer",
  "Civil Engineer",
  "HVAC Technician",
  "Plumber",
  "Carpenter",
  "Transport Manager",
  "Transport Officer",
  "Transport Coordinator",
  "Driver",
  "Vehicle Attendant",
  "Security Officer",
  "Security Supervisor",
  "Security Guard",
  "Fire & Safety Officer",
  "Chief Information Officer",
  "IT Manager",
  "System Administrator",
  "Network Administrator",
  "Database Administrator",
  "Software Developer",
  "Helpdesk Officer",
  "Digital Learning Officer",
  "LMS Administrator",
  "Librarian",
  "Deputy Librarian",
  "Assistant Librarian",
  "Library Assistant",
  "Digital Library Officer",
  "Chief Warden",
  "Deputy Warden",
  "Hostel Warden",
  "Assistant Warden",
  "Hostel Manager",
  "Hostel Office Staff",
  "Medical Officer",
  "Nurse",
  "Psychologist",
  "Cafeteria Manager",
  "Cafeteria Staff",
  "Housekeeping Supervisor",
  "Housekeeping Staff",
];
const USER_MANAGEMENT_ROLE_MATRIX: Record<string, { creatableRoleSet: Set<string>; scopedToDepartment: boolean }> = {
  "Master Admin": { creatableRoleSet: buildRoleSet(USER_ROLE_OPTIONS), scopedToDepartment: false },
  "Admin": { creatableRoleSet: buildRoleSet(USER_ROLE_OPTIONS.filter((role) => role !== "Master Admin")), scopedToDepartment: false },
  "Administrator": { creatableRoleSet: buildRoleSet(USER_ROLE_OPTIONS.filter((role) => role !== "Master Admin")), scopedToDepartment: false },
  "Dean (P&M)": {
    creatableRoleSet: buildRoleSet(["Dean", "Deputy", "Deputy Dean (P&M)", "HOD", "Timetable Coordinator", "Event Coordinator", "Faculty", "Maintenance Staff", "Infrastructure Manager"]),
    scopedToDepartment: false,
  },
  "HOD": { creatableRoleSet: buildRoleSet(["Timetable Coordinator", "Event Coordinator"]), scopedToDepartment: true },
};
const getUserManagementPolicy = (user: any) => USER_MANAGEMENT_ROLE_MATRIX[normalizeRoleLabel(user?.role)] || null;
const DASHBOARD_VIEW_MODE_VALUES = new Set(["Visual", "Text", "Hybrid"]);
const normalizeUserAccessTypeValue = (value: any) => {
  const normalized = value?.toString().trim().toLowerCase() || "";
  if (!normalized) return "";
  if (normalized === "global") return "Global";
  if (normalized === "school") return "School";
  if (normalized === "department") return "Department";
  if (normalized === "custom") return "Custom";
  return value?.toString().trim() || "";
};
const normalizeDashboardViewMode = (value: any) => {
  const normalized = value?.toString().trim().toLowerCase() || "";
  if (!normalized) return null;
  if (normalized === "visual") return "Visual";
  if (normalized === "text") return "Text";
  if (normalized === "hybrid") return "Hybrid";
  return null;
};

const getCampusDateTimeParts = (value: Date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(value);

  const readPart = (type: string) => parts.find(part => part.type === type)?.value || "";
  return {
    date: `${readPart("year")}-${readPart("month")}-${readPart("day")}`,
    time: `${readPart("hour")}:${readPart("minute")}`,
  };
};

const getPrimarySchemaSql = (dialect: DatabaseDialect) => {
  const idDefinition = dialect === "postgres" ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const timestampType = dialect === "postgres" ? "TIMESTAMP" : "DATETIME";

  return `
    CREATE TABLE IF NOT EXISTS users (
      id ${idDefinition},
      full_name TEXT NOT NULL,
      employee_id TEXT UNIQUE NOT NULL,
      school TEXT,
      department TEXT,
      designation TEXT,
      role TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      mobile_number TEXT,
      password TEXT NOT NULL,
      responsibilities TEXT,
      access_limits TEXT,
      access_type TEXT,
      access_scope TEXT,
      access_paths TEXT,
      dashboard_view_mode TEXT,
      force_password_change INTEGER DEFAULT 0,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS custom_roles (
      id ${idDefinition},
      role_name TEXT UNIQUE NOT NULL,
      category TEXT,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP
    );

    -- These catalogues deliberately do not change existing rooms or user roles.
    -- They provide controlled master data for future room creation and review.
    CREATE TABLE IF NOT EXISTS room_usage_categories (
      id ${idDefinition},
      category_name TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draft',
      description TEXT,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS room_type_catalog (
      id ${idDefinition},
      type_name TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draft',
      description TEXT,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS room_type_usage_mappings (
      id ${idDefinition},
      room_type_id INTEGER NOT NULL,
      usage_category_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draft',
      is_primary INTEGER DEFAULT 0,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(room_type_id, usage_category_id),
      FOREIGN KEY(room_type_id) REFERENCES room_type_catalog(id),
      FOREIGN KEY(usage_category_id) REFERENCES room_usage_categories(id)
    );

    -- Personnel designations are intentionally separate from application roles.
    -- A designation may later be assigned to an official without granting login permissions.
    CREATE TABLE IF NOT EXISTS functional_categories (
      id ${idDefinition},
      category_name TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draft',
      description TEXT,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS personnel_designations (
      id ${idDefinition},
      designation_name TEXT UNIQUE NOT NULL,
      role_nature TEXT,
      status TEXT NOT NULL DEFAULT 'Draft',
      description TEXT,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS designation_category_mappings (
      id ${idDefinition},
      designation_id INTEGER NOT NULL,
      functional_category_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Draft',
      is_primary INTEGER DEFAULT 0,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(designation_id, functional_category_id),
      FOREIGN KEY(designation_id) REFERENCES personnel_designations(id),
      FOREIGN KEY(functional_category_id) REFERENCES functional_categories(id)
    );

    -- An official is a university person record. It is intentionally separate
    -- from a login account: many office holders need a designation, responsibility
    -- and cabin, but never need application access.
    CREATE TABLE IF NOT EXISTS officials (
      id ${idDefinition},
      official_code TEXT UNIQUE,
      full_name TEXT NOT NULL,
      employee_id TEXT,
      email TEXT,
      linked_user_id INTEGER UNIQUE,
      status TEXT NOT NULL DEFAULT 'Active',
      remarks TEXT,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(linked_user_id) REFERENCES users(id)
    );

    -- Assignment records express institutional responsibility. They do not
    -- grant application permissions. HOD records use assignment_kind = 'HOD'
    -- and remain separate from optional application user accounts.
    CREATE TABLE IF NOT EXISTS official_responsibility_assignments (
      id ${idDefinition},
      assignment_kind TEXT NOT NULL,
      user_id INTEGER,
      official_id INTEGER,
      designation_id INTEGER NOT NULL,
      responsibility_title TEXT,
      scope_type TEXT NOT NULL,
      scope_name TEXT,
      school_id INTEGER,
      department_id INTEGER,
      effective_from TEXT,
      effective_to TEXT,
      status TEXT NOT NULL DEFAULT 'Active',
      remarks TEXT,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(official_id) REFERENCES officials(id),
      FOREIGN KEY(designation_id) REFERENCES personnel_designations(id),
      FOREIGN KEY(school_id) REFERENCES schools(id),
      FOREIGN KEY(department_id) REFERENCES departments(id)
    );

    CREATE TABLE IF NOT EXISTS campuses (
      id ${idDefinition},
      campus_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      location TEXT,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS buildings (
      id ${idDefinition},
      building_id TEXT UNIQUE NOT NULL,
      campus_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      structure_type TEXT DEFAULT 'direct',
      booking_policy TEXT NOT NULL DEFAULT 'standard',
      planned_block_count INTEGER DEFAULT 0,
      planned_floor_count INTEGER DEFAULT 0,
      first_floor_number INTEGER DEFAULT 0,
      description TEXT,
      FOREIGN KEY(campus_id) REFERENCES campuses(id)
    );

    CREATE TABLE IF NOT EXISTS blocks (
      id ${idDefinition},
      block_id TEXT UNIQUE NOT NULL,
      building_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      planned_floor_count INTEGER DEFAULT 0,
      first_floor_number INTEGER DEFAULT 0,
      description TEXT,
      FOREIGN KEY(building_id) REFERENCES buildings(id)
    );

    CREATE TABLE IF NOT EXISTS floors (
      id ${idDefinition},
      floor_id TEXT UNIQUE NOT NULL,
      block_id INTEGER NOT NULL,
      floor_number INTEGER NOT NULL,
      description TEXT,
      FOREIGN KEY(block_id) REFERENCES blocks(id)
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id ${idDefinition},
      room_id TEXT UNIQUE NOT NULL,
      room_number TEXT NOT NULL,
      room_name TEXT,
      room_aliases TEXT,
      floor_id INTEGER NOT NULL,
      parent_room_id INTEGER,
      room_layout TEXT DEFAULT 'Normal',
      sub_room_count INTEGER,
      room_section_name TEXT,
      usage_category TEXT,
      is_bookable INTEGER DEFAULT 1,
      room_type TEXT NOT NULL,
      lab_name TEXT,
      restroom_type TEXT,
      capacity INTEGER NOT NULL,
      accessibility TEXT,
      status TEXT DEFAULT 'Available',
      FOREIGN KEY(floor_id) REFERENCES floors(id),
      FOREIGN KEY(parent_room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS cameras (
      id ${idDefinition},
      camera_code TEXT UNIQUE NOT NULL,
      camera_name TEXT NOT NULL,
      camera_type TEXT,
      camera_ip TEXT,
      camera_make TEXT,
      room_id INTEGER NOT NULL,
      placement TEXT,
      coverage_description TEXT,
      stream_type TEXT NOT NULL,
      stream_url TEXT,
      nvr_ip TEXT,
      rtsp_port TEXT,
      channel_number TEXT,
      stream_number TEXT,
      public_ip TEXT,
      stream_transport TEXT,
      status TEXT NOT NULL DEFAULT 'Online',
      recording_enabled INTEGER DEFAULT 0,
      access_level TEXT DEFAULT 'Security',
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS schools (
      id ${idDefinition},
      school_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      type TEXT,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS departments (
      id ${idDefinition},
      department_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      school_id INTEGER NOT NULL,
      type TEXT,
      description TEXT,
      FOREIGN KEY(school_id) REFERENCES schools(id)
    );

    CREATE TABLE IF NOT EXISTS faculties (
      id ${idDefinition},
      faculty_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      display_name TEXT NOT NULL,
      employee_id TEXT,
      designation TEXT NOT NULL,
      joining_designation TEXT,
      employment_type TEXT,
      faculty_status TEXT NOT NULL,
      school TEXT NOT NULL,
      department TEXT NOT NULL,
      official_email TEXT,
      phone_number TEXT,
      office_room_cabin TEXT,
      date_of_joining TEXT,
      teaching_experience_years REAL,
      research_experience_years REAL,
      industry_experience_years REAL,
      total_experience_years REAL,
      experience_display TEXT,
      highest_qualification TEXT,
      qualification_institution TEXT,
      year_of_qualification TEXT,
      specialization TEXT,
      subjects_expertise TEXT,
      research_interests TEXT,
      profile_summary TEXT,
      orcid_id TEXT,
      orcid_url TEXT,
      scopus_author_id TEXT,
      scopus_url TEXT,
      web_of_science_researcherid TEXT,
      web_of_science_url TEXT,
      publications_count_snapshot INTEGER,
      citations_count_snapshot INTEGER,
      h_index_snapshot INTEGER,
      projects_count_snapshot INTEGER,
      patents_count_snapshot INTEGER,
      phd_guided_count_snapshot INTEGER,
      metrics_last_updated_on TEXT,
      cv_file_name TEXT,
      cv_file_url_path TEXT,
      cv_upload_date TEXT,
      cv_version TEXT,
      cv_file_size TEXT,
      faculty_photo_url_path TEXT
    );

    CREATE TABLE IF NOT EXISTS user_school_assignments (
      id ${idDefinition},
      user_id INTEGER NOT NULL,
      school_id INTEGER NOT NULL,
      is_primary INTEGER DEFAULT 0,
      valid_from DATE,
      valid_until DATE,
      status TEXT DEFAULT 'Active',
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(school_id) REFERENCES schools(id)
    );

    CREATE TABLE IF NOT EXISTS user_department_assignments (
      id ${idDefinition},
      user_id INTEGER NOT NULL,
      department_id INTEGER NOT NULL,
      is_primary INTEGER DEFAULT 0,
      valid_from DATE,
      valid_until DATE,
      status TEXT DEFAULT 'Active',
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(department_id) REFERENCES departments(id)
    );

    CREATE TABLE IF NOT EXISTS department_allocations (
      id ${idDefinition},
      academic_calendar_id INTEGER,
      school_id INTEGER NOT NULL,
      department_id INTEGER,
      room_id INTEGER NOT NULL,
      semester TEXT,
      room_type TEXT,
      capacity INTEGER,
      mapping_mode TEXT DEFAULT 'Shared',
      priority_level INTEGER,
      start_date DATE,
      end_date DATE,
      status TEXT DEFAULT 'Active',
      FOREIGN KEY(academic_calendar_id) REFERENCES academic_calendars(id),
      FOREIGN KEY(school_id) REFERENCES schools(id),
      FOREIGN KEY(department_id) REFERENCES departments(id),
      FOREIGN KEY(room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS hod_room_allocations (
      id ${idDefinition},
      academic_calendar_id INTEGER,
      school_id INTEGER NOT NULL,
      hod_user_id INTEGER NOT NULL,
      room_id INTEGER NOT NULL,
      semester TEXT,
      room_type TEXT,
      capacity INTEGER,
      notes TEXT,
      start_date DATE,
      end_date DATE,
      status TEXT DEFAULT 'Active',
      FOREIGN KEY(academic_calendar_id) REFERENCES academic_calendars(id),
      FOREIGN KEY(school_id) REFERENCES schools(id),
      FOREIGN KEY(hod_user_id) REFERENCES users(id),
      FOREIGN KEY(room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS space_assignments (
      id ${idDefinition},
      assignee_type TEXT NOT NULL,
      official_user_id INTEGER,
      official_id INTEGER,
      department_id INTEGER,
      scope_type TEXT NOT NULL,
      building_id INTEGER NOT NULL,
      block_id INTEGER,
      floor_id INTEGER,
      room_id INTEGER,
      assignment_role TEXT,
      use_mode TEXT NOT NULL DEFAULT 'Administrative',
      exclusive_to_chancellor INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      start_date DATE,
      end_date DATE,
      notes TEXT,
      FOREIGN KEY(official_user_id) REFERENCES users(id),
      FOREIGN KEY(official_id) REFERENCES officials(id),
      FOREIGN KEY(department_id) REFERENCES departments(id),
      FOREIGN KEY(building_id) REFERENCES buildings(id),
      FOREIGN KEY(block_id) REFERENCES blocks(id),
      FOREIGN KEY(floor_id) REFERENCES floors(id),
      FOREIGN KEY(room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS timing_profiles (
      id ${idDefinition},
      profile_id TEXT UNIQUE NOT NULL,
      profile_name TEXT NOT NULL,
      school_id INTEGER,
      department_id INTEGER,
      program TEXT,
      specialization TEXT,
      academic_year TEXT,
      year_of_study TEXT,
      semester TEXT,
      section TEXT,
      working_days TEXT,
      slot_pattern TEXT NOT NULL,
      notes TEXT,
      FOREIGN KEY(school_id) REFERENCES schools(id),
      FOREIGN KEY(department_id) REFERENCES departments(id)
    );

    CREATE TABLE IF NOT EXISTS academic_calendars (
      id ${idDefinition},
      calendar_id TEXT UNIQUE NOT NULL,
      school_id INTEGER NOT NULL,
      department_id INTEGER NOT NULL,
      program TEXT,
      batch TEXT,
      specialization TEXT,
      academic_year TEXT,
      year_of_study TEXT,
      semester TEXT,
      timing_profile_id INTEGER,
      event_type TEXT,
      title TEXT NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      status TEXT DEFAULT 'Upcoming',
      notes TEXT,
      FOREIGN KEY(school_id) REFERENCES schools(id),
      FOREIGN KEY(department_id) REFERENCES departments(id),
      FOREIGN KEY(timing_profile_id) REFERENCES timing_profiles(id)
    );

    CREATE TABLE IF NOT EXISTS batch_room_allocations (
      id ${idDefinition},
      allocation_id TEXT UNIQUE NOT NULL,
      academic_calendar_id INTEGER,
      school_id INTEGER NOT NULL,
      department_id INTEGER NOT NULL,
      room_id INTEGER NOT NULL,
      program TEXT,
      batch TEXT,
      specialization TEXT,
      academic_year TEXT,
      year_of_study TEXT,
      semester TEXT,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      allocation_mode TEXT DEFAULT 'Shared',
      source_mapping_mode TEXT DEFAULT 'Shared',
      mapping_priority INTEGER,
      allocation_pattern TEXT DEFAULT 'Single Room',
      split_group_id TEXT,
      room_type TEXT,
      capacity INTEGER,
      status TEXT DEFAULT 'Planned',
      notes TEXT,
      FOREIGN KEY(academic_calendar_id) REFERENCES academic_calendars(id),
      FOREIGN KEY(school_id) REFERENCES schools(id),
      FOREIGN KEY(department_id) REFERENCES departments(id),
      FOREIGN KEY(room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS equipment (
      id ${idDefinition},
      equipment_id TEXT UNIQUE NOT NULL,
      room_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      installation_date DATE,
      condition TEXT,
      maintenance_status TEXT,
      FOREIGN KEY(room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id ${idDefinition},
      schedule_id TEXT UNIQUE NOT NULL,
      schedule_code TEXT,
      session_group_id TEXT,
      department_id INTEGER,
      program TEXT,
      specialization TEXT,
      section TEXT,
      course_code TEXT,
      course_name TEXT,
      faculty_code TEXT,
      faculty_display_name TEXT,
      faculty_full_name TEXT,
      faculty TEXT,
      room_id INTEGER,
      room_label TEXT,
      day_of_week TEXT,
      start_time TEXT,
      end_time TEXT,
      student_count INTEGER,
      semester TEXT,
      import_status TEXT,
      review_note TEXT,
      source_file TEXT,
      FOREIGN KEY(department_id) REFERENCES departments(id),
      FOREIGN KEY(room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id ${idDefinition},
      request_id TEXT UNIQUE NOT NULL,
      faculty_name TEXT NOT NULL,
      department_id INTEGER,
      event_name TEXT,
      student_count INTEGER,
      room_type TEXT,
      room_id INTEGER,
      equipment_required TEXT,
      purpose TEXT,
      notes TEXT,
      date DATE,
      start_time TEXT,
      end_time TEXT,
      status TEXT DEFAULT 'Pending',
      purpose_type TEXT DEFAULT 'Non-Academic',
      timing_override INTEGER DEFAULT 0,
      recommended_by TEXT,
      decided_by TEXT,
      request_group_id TEXT,
      FOREIGN KEY(department_id) REFERENCES departments(id),
      FOREIGN KEY(room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS maintenance (
      id ${idDefinition},
      maintenance_id TEXT UNIQUE NOT NULL,
      room_id INTEGER NOT NULL,
      equipment_name TEXT,
      issue_description TEXT,
      reported_date DATE,
      assigned_staff TEXT,
      status TEXT DEFAULT 'Pending',
      FOREIGN KEY(room_id) REFERENCES rooms(id)
    );

    CREATE TABLE IF NOT EXISTS reset_tokens (
      id ${idDefinition},
      email TEXT NOT NULL,
      token TEXT NOT NULL,
      expires_at ${timestampType} NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_schedules_room_id ON schedules(room_id);
    CREATE INDEX IF NOT EXISTS idx_schedules_day_of_week ON schedules(day_of_week);
    CREATE INDEX IF NOT EXISTS idx_schedules_department_id ON schedules(department_id);
    CREATE INDEX IF NOT EXISTS idx_rooms_floor_id ON rooms(floor_id);
    CREATE INDEX IF NOT EXISTS idx_batch_room_allocations_department_id ON batch_room_allocations(department_id);
    CREATE INDEX IF NOT EXISTS idx_batch_room_allocations_room_id ON batch_room_allocations(room_id);
    CREATE INDEX IF NOT EXISTS idx_department_allocations_room_id ON department_allocations(room_id);
    CREATE INDEX IF NOT EXISTS idx_department_allocations_department_id ON department_allocations(department_id);
    CREATE INDEX IF NOT EXISTS idx_hod_room_allocations_hod_user_id ON hod_room_allocations(hod_user_id);
    CREATE INDEX IF NOT EXISTS idx_hod_room_allocations_room_id ON hod_room_allocations(room_id);
    CREATE INDEX IF NOT EXISTS idx_space_assignments_official_user_id ON space_assignments(official_user_id);
    CREATE INDEX IF NOT EXISTS idx_space_assignments_department_id ON space_assignments(department_id);
    CREATE INDEX IF NOT EXISTS idx_space_assignments_building_id ON space_assignments(building_id);
    CREATE INDEX IF NOT EXISTS idx_space_assignments_room_id ON space_assignments(room_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_room_id ON bookings(room_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(date);
    CREATE INDEX IF NOT EXISTS idx_custom_roles_status ON custom_roles(status);
  `;
};

if (process.env.DATABASE_RESET === "true" && (!databaseProvider || databaseProvider.trim().toLowerCase() === "sqlite") && !databaseUrl) {
  if (fs.existsSync(databasePath)) {
    fs.rmSync(databasePath);
    console.log(`DATABASE_RESET=true: deleted existing database at ${databasePath}`);
  }
}

let db!: DatabaseClient;
let dbInitializationError: string | null = null;

const seedAdmin = async () => {
  // The default recovery account must be checked by its own identity. A
  // different Administrator or Master Admin must not prevent this account
  // from being created on a newly provisioned database.
  const admin = await db.prepare(`
    SELECT * FROM users
    WHERE LOWER(email) = LOWER('admin@smartcampus.ai')
    LIMIT 1
  `).get();
  if (!admin) {
    const hashedPassword = bcrypt.hashSync("admin123", 10);
    await db.prepare(`
      INSERT INTO users (full_name, employee_id, role, email, password)
      VALUES (?, ?, ?, ?, ?)
    `).run("Master Admin", "ADMIN001", "Master Admin", "admin@smartcampus.ai", hashedPassword);
    console.log("Master Admin created: admin@smartcampus.ai / admin123");
  }
};

// These are the values already accepted by the live Room Management screen.
// Seeding them makes the new catalogue non-destructive: existing rooms remain
// valid while future room forms can use the type-to-category mapping.
const ROOM_CATALOG_SEED: Record<string, string[]> = {
  Access: ['Entrance', 'Main Entrance', 'Exit', 'Emergency Exit', 'Corridor', 'Staircase', 'Waiting Area'],
  Administration: ['Admin Office', 'DFA Office', 'Examination Section', 'Reception'],
  Dining: ['Cafeteria', 'Pantry'],
  Examination: ['Exam Hall', 'Placement Assessment Hall', 'Examination Section'],
  Healthcare: ['Medical Room'],
  'Lab Work': ['Lab', 'Computer Lab', 'Language Lab', 'Research Lab', 'Classroom Lab', 'Multipurpose Lab', 'Workshop', 'Studio'],
  Meeting: ['Meeting Room', 'Conference Room', 'Board Room'],
  Multipurpose: ['Multipurpose Room', 'Multipurpose Classroom', 'Multipurpose Lecture Hall', 'Student Activity Room', 'Auditorium', 'Mini Auditorium', 'Common Room', 'Lounge'],
  Office: ['Office', 'Faculty Room', 'Staff Room', 'HOD Cabin', 'Dean Office', 'DFA Office'],
  Restricted: ['Server Room', 'Records Room', 'Electrical Room', 'Library', 'Reading Room'],
  Restroom: ['Restroom'],
  Security: ['Security Room'],
  Sports: ['Sports Room', 'Gym'],
  Storage: ['Store', 'Records Room'],
  Teaching: ['Classroom', 'Smart Classroom', 'Lecture Hall', 'Tutorial Room', 'Seminar Hall', 'Classroom Lab', 'Computer Lab', 'Language Lab', 'Studio'],
  Utility: ['Utility', 'Maintenance Room', 'Electrical Room'],
};

const seedRoomClassificationCatalog = async () => {
  for (const categoryName of Object.keys(ROOM_CATALOG_SEED)) {
    await db.prepare("INSERT INTO room_usage_categories (category_name, status) VALUES (?, 'Active') ON CONFLICT(category_name) DO NOTHING").run(categoryName);
  }
  const typeNames = Array.from(new Set(Object.values(ROOM_CATALOG_SEED).flat()));
  for (const typeName of typeNames) {
    await db.prepare("INSERT INTO room_type_catalog (type_name, status) VALUES (?, 'Active') ON CONFLICT(type_name) DO NOTHING").run(typeName);
  }
  for (const [categoryName, mappedTypes] of Object.entries(ROOM_CATALOG_SEED)) {
    const category = await db.prepare("SELECT id FROM room_usage_categories WHERE category_name = ?").get(categoryName) as any;
    for (const typeName of mappedTypes) {
      const roomType = await db.prepare("SELECT id FROM room_type_catalog WHERE type_name = ?").get(typeName) as any;
      if (!category || !roomType) continue;
      await db.prepare(
        "INSERT INTO room_type_usage_mappings (room_type_id, usage_category_id, status, is_primary) VALUES (?, ?, 'Active', ?) ON CONFLICT(room_type_id, usage_category_id) DO NOTHING",
      ).run(roomType.id, category.id, mappedTypes[0] === typeName ? 1 : 0);
    }
  }
};

try {
  db = await createDatabaseClient({
    databasePath,
    databaseUrl,
    provider: databaseProvider,
  });
  await db.exec(getPrimarySchemaSql(db.dialect));
  await seedAdmin();
  await seedRoomClassificationCatalog();
} catch (err: any) {
  dbInitializationError = err?.message || "Database initialization failed";
  console.error("[Smart Campus] Database initialization failed:", dbInitializationError);
}

const ensureColumn = async (tableName: string, columnName: string, definition: string) => {
  await db.ensureColumn(tableName, columnName, definition);
};

const ensureBookingColumns = async () => {
  await ensureColumn("bookings", "purpose", "TEXT");
  await ensureColumn("bookings", "purpose_type", "TEXT DEFAULT 'Non-Academic'");
  await ensureColumn("bookings", "timing_override", "INTEGER DEFAULT 0");
  await ensureColumn("bookings", "notes", "TEXT");
  await ensureColumn("bookings", "recommended_by", "TEXT");
  await ensureColumn("bookings", "decided_by", "TEXT");
  await ensureColumn("bookings", "request_group_id", "TEXT");
  await ensureColumn("bookings", "multi_request_id", "TEXT");
  await ensureColumn("bookings", "request_type", "TEXT DEFAULT 'Department Room'");
  await ensureColumn("bookings", "required_capacity", "INTEGER");
  await ensureColumn("bookings", "preferred_building", "TEXT");
  await ensureColumn("bookings", "status_remark", "TEXT");
  await ensureColumn("bookings", "allocation_note", "TEXT");
};

let ensuredBookingColumnsPromise: Promise<void> | null = null;
const ensureBookingColumnsReady = async () => {
  if (!ensuredBookingColumnsPromise) {
    ensuredBookingColumnsPromise = ensureBookingColumns().catch(error => {
      ensuredBookingColumnsPromise = null;
      throw error;
    });
  }
  await ensuredBookingColumnsPromise;
};

await ensureBookingColumnsReady();
await ensureColumn("buildings", "structure_type", "TEXT DEFAULT 'direct'");
await ensureColumn("buildings", "booking_policy", "TEXT NOT NULL DEFAULT 'standard'");
await ensureColumn("buildings", "planned_block_count", "INTEGER DEFAULT 0");
await ensureColumn("buildings", "planned_floor_count", "INTEGER DEFAULT 0");
await ensureColumn("buildings", "first_floor_number", "INTEGER DEFAULT 0");
await ensureColumn("blocks", "planned_floor_count", "INTEGER DEFAULT 0");
await ensureColumn("blocks", "first_floor_number", "INTEGER DEFAULT 0");
await ensureColumn("department_allocations", "hod_user_id", "INTEGER");
await ensureColumn("department_allocations", "academic_calendar_id", "INTEGER");
await ensureColumn("department_allocations", "start_date", "DATE");
await ensureColumn("department_allocations", "end_date", "DATE");
await ensureColumn("department_allocations", "status", "TEXT DEFAULT 'Active'");
await ensureColumn("department_allocations", "mapping_mode", "TEXT DEFAULT 'Shared'");
await ensureColumn("department_allocations", "priority_level", "INTEGER");
await ensureColumn("hod_room_allocations", "academic_calendar_id", "INTEGER");
await ensureColumn("hod_room_allocations", "start_date", "DATE");
await ensureColumn("hod_room_allocations", "end_date", "DATE");
await ensureColumn("hod_room_allocations", "status", "TEXT DEFAULT 'Active'");
await ensureColumn("rooms", "parent_room_id", "INTEGER");
await ensureColumn("rooms", "room_layout", "TEXT DEFAULT 'Normal'");
await ensureColumn("rooms", "room_aliases", "TEXT");
await ensureColumn("rooms", "room_name", "TEXT");
await ensureColumn("rooms", "sub_room_count", "INTEGER");
await ensureColumn("rooms", "room_section_name", "TEXT");
await ensureColumn("rooms", "usage_category", "TEXT");
await ensureColumn("rooms", "is_bookable", "INTEGER DEFAULT 1");
await ensureColumn("rooms", "lab_name", "TEXT");
await ensureColumn("rooms", "restroom_type", "TEXT");
await ensureColumn("schedules", "room_label", "TEXT");
await ensureColumn("schedules", "section", "TEXT");
await ensureColumn("schedules", "specialization", "TEXT");
await ensureColumn("schedules", "program", "TEXT");
await ensureColumn("schedules", "faculty_code", "TEXT");
await ensureColumn("schedules", "faculty_display_name", "TEXT");
await ensureColumn("schedules", "faculty_full_name", "TEXT");
await ensureColumn("schedules", "semester", "TEXT");
await ensureColumn("schedules", "year_of_study", "TEXT");
await ensureColumn("schedules", "import_status", "TEXT");
await ensureColumn("schedules", "review_note", "TEXT");
await ensureColumn("schedules", "schedule_code", "TEXT");
await ensureColumn("schedules", "source_file", "TEXT");
await ensureColumn("schedules", "session_group_id", "TEXT");
await ensureColumn("users", "responsibilities", "TEXT");
await ensureColumn("users", "access_limits", "TEXT");
await ensureColumn("users", "school", "TEXT");
await ensureColumn("users", "access_type", "TEXT");
await ensureColumn("users", "access_scope", "TEXT");
await ensureColumn("users", "access_paths", "TEXT");
await ensureColumn("users", "dashboard_view_mode", "TEXT");
await ensureColumn("users", "force_password_change", "INTEGER DEFAULT 0");
await ensureColumn("official_responsibility_assignments", "official_id", "INTEGER");
await ensureColumn("space_assignments", "official_id", "INTEGER");
await ensureColumn("space_assignments", "exclusive_to_chancellor", "INTEGER NOT NULL DEFAULT 0");
await ensureColumn("bookings", "requester_user_id", "INTEGER");
await ensureColumn("user_school_assignments", "is_primary", "INTEGER DEFAULT 0");
await ensureColumn("user_school_assignments", "valid_from", "DATE");
await ensureColumn("user_school_assignments", "valid_until", "DATE");
await ensureColumn("user_school_assignments", "status", "TEXT DEFAULT 'Active'");
await ensureColumn("user_department_assignments", "is_primary", "INTEGER DEFAULT 0");
await ensureColumn("user_department_assignments", "valid_from", "DATE");
await ensureColumn("user_department_assignments", "valid_until", "DATE");
await ensureColumn("user_department_assignments", "status", "TEXT DEFAULT 'Active'");
await ensureColumn("batch_room_allocations", "allocation_mode", "TEXT DEFAULT 'Shared'");
await ensureColumn("batch_room_allocations", "source_mapping_mode", "TEXT DEFAULT 'Shared'");
await ensureColumn("batch_room_allocations", "mapping_priority", "INTEGER");
await ensureColumn("batch_room_allocations", "allocation_pattern", "TEXT DEFAULT 'Single Room'");
await ensureColumn("batch_room_allocations", "split_group_id", "TEXT");
await ensureColumn("academic_calendars", "timing_profile_id", "INTEGER");
await ensureColumn("timing_profiles", "specialization", "TEXT");
await ensureColumn("academic_calendars", "specialization", "TEXT");
await ensureColumn("batch_room_allocations", "specialization", "TEXT");
await ensureColumn("cameras", "camera_ip", "TEXT");
await ensureColumn("cameras", "camera_make", "TEXT");
await ensureColumn("cameras", "public_ip", "TEXT");
await ensureColumn("cameras", "stream_transport", "TEXT");

const makeOfficialResponsibilitiesIndependentOfLogin = async () => {
  if (db.dialect === "postgres") {
    await db.exec("ALTER TABLE official_responsibility_assignments ALTER COLUMN user_id DROP NOT NULL");
  } else {
    const columns = await db.prepare("PRAGMA table_info(official_responsibility_assignments)").all() as any[];
    const userIdColumn = columns.find(column => column.name === "user_id");
    if (userIdColumn?.notnull) {
      await db.transaction(async (transactionDb) => {
        await transactionDb.exec(`
          CREATE TABLE official_responsibility_assignments_next (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            assignment_kind TEXT NOT NULL,
            user_id INTEGER,
            official_id INTEGER,
            designation_id INTEGER NOT NULL,
            responsibility_title TEXT,
            scope_type TEXT NOT NULL,
            scope_name TEXT,
            school_id INTEGER,
            department_id INTEGER,
            effective_from TEXT,
            effective_to TEXT,
            status TEXT NOT NULL DEFAULT 'Active',
            remarks TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(user_id) REFERENCES users(id),
            FOREIGN KEY(official_id) REFERENCES officials(id),
            FOREIGN KEY(designation_id) REFERENCES personnel_designations(id),
            FOREIGN KEY(school_id) REFERENCES schools(id),
            FOREIGN KEY(department_id) REFERENCES departments(id)
          );
          INSERT INTO official_responsibility_assignments_next (
            id, assignment_kind, user_id, official_id, designation_id,
            responsibility_title, scope_type, scope_name, school_id, department_id,
            effective_from, effective_to, status, remarks, created_at
          )
          SELECT
            id, assignment_kind, user_id, official_id, designation_id,
            responsibility_title, scope_type, scope_name, school_id, department_id,
            effective_from, effective_to, status, remarks, created_at
          FROM official_responsibility_assignments;
          DROP TABLE official_responsibility_assignments;
          ALTER TABLE official_responsibility_assignments_next RENAME TO official_responsibility_assignments;
        `);
      });
    }
  }
  await db.exec("CREATE INDEX IF NOT EXISTS idx_official_responsibility_assignments_official_id ON official_responsibility_assignments(official_id)");
  await db.exec("CREATE INDEX IF NOT EXISTS idx_space_assignments_official_id ON space_assignments(official_id)");
};

// A Common School Resource (for example, a school seminar hall) belongs to a
// school pool rather than one department. Keep the department nullable so the
// same resource can become eligible for every department in that school.
const makeDepartmentAllocationDepartmentOptional = async () => {
  if (db.dialect === "postgres") {
    await db.exec("ALTER TABLE department_allocations ALTER COLUMN department_id DROP NOT NULL");
    return;
  }

  const columns = await db.prepare("PRAGMA table_info(department_allocations)").all() as any[];
  const departmentColumn = columns.find(column => column.name === "department_id");
  if (!departmentColumn?.notnull) return;

  await db.transaction(async (transactionDb) => {
    await transactionDb.exec(`
      CREATE TABLE department_allocations_next (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        academic_calendar_id INTEGER,
        school_id INTEGER NOT NULL,
        department_id INTEGER,
        room_id INTEGER NOT NULL,
        semester TEXT,
        room_type TEXT,
        capacity INTEGER,
        mapping_mode TEXT DEFAULT 'Shared',
        priority_level INTEGER,
        start_date DATE,
        end_date DATE,
        status TEXT DEFAULT 'Active',
        FOREIGN KEY(academic_calendar_id) REFERENCES academic_calendars(id),
        FOREIGN KEY(school_id) REFERENCES schools(id),
        FOREIGN KEY(department_id) REFERENCES departments(id),
        FOREIGN KEY(room_id) REFERENCES rooms(id)
      );
      INSERT INTO department_allocations_next (
        id, academic_calendar_id, school_id, department_id, room_id, semester,
        room_type, capacity, mapping_mode, priority_level, start_date, end_date, status
      ) SELECT
        id, academic_calendar_id, school_id, department_id, room_id, semester,
        room_type, capacity, COALESCE(mapping_mode, 'Shared'), priority_level, start_date, end_date, status
      FROM department_allocations;
      DROP TABLE department_allocations;
      ALTER TABLE department_allocations_next RENAME TO department_allocations;
    `);
  });
  await db.exec("CREATE INDEX IF NOT EXISTS idx_department_allocations_room_id ON department_allocations(room_id)");
  await db.exec("CREATE INDEX IF NOT EXISTS idx_department_allocations_department_id ON department_allocations(department_id)");
};

const migrateLegacyUserOfficials = async () => {
  await db.prepare(`
    INSERT OR IGNORE INTO officials (full_name, employee_id, email, linked_user_id, status, remarks)
    SELECT DISTINCT
      COALESCE(NULLIF(TRIM(u.full_name), ''), NULLIF(TRIM(u.email), ''), 'Unnamed official'),
      u.employee_id,
      u.email,
      u.id,
      'Active',
      'Created automatically from an existing user-linked assignment.'
    FROM users u
    WHERE EXISTS (SELECT 1 FROM official_responsibility_assignments pra WHERE pra.user_id = u.id)
       OR EXISTS (SELECT 1 FROM space_assignments sa WHERE sa.official_user_id = u.id)
  `).run();
  await db.prepare(`
    UPDATE official_responsibility_assignments
    SET official_id = (SELECT id FROM officials WHERE linked_user_id = official_responsibility_assignments.user_id)
    WHERE official_id IS NULL AND user_id IS NOT NULL
  `).run();
  await db.prepare(`
    UPDATE space_assignments
    SET official_id = (SELECT id FROM officials WHERE linked_user_id = space_assignments.official_user_id)
    WHERE official_id IS NULL AND official_user_id IS NOT NULL
  `).run();

  // HOD Management formerly created users directly. Preserve those existing
  // records as institutional HOD assignments, without creating any new users.
  const hodDesignation = await db.prepare(`
    SELECT id FROM personnel_designations
    WHERE LOWER(REPLACE(TRIM(designation_name), '.', '')) IN ('hod', 'head of department')
      AND status = 'Active'
    LIMIT 1
  `).get() as any;
  if (!hodDesignation) return;

  const legacyHodUsers = await db.prepare(`
    SELECT id, full_name, employee_id, email, school, department
    FROM users
    WHERE LOWER(REPLACE(TRIM(role), '.', '')) IN ('hod', 'head of department')
  `).all() as any[];
  for (const legacyHod of legacyHodUsers) {
    // Prefer the original Official Directory record by its real-world identity.
    // Earlier migration logic looked only at linked_user_id and therefore made a
    // second record when an existing official had not yet been linked to the user.
    let official = await db.prepare(`
      SELECT id, linked_user_id, remarks
      FROM officials
      WHERE (
        (? <> '' AND LOWER(TRIM(COALESCE(employee_id, ''))) = LOWER(TRIM(?)))
        OR (? <> '' AND LOWER(TRIM(COALESCE(email, ''))) = LOWER(TRIM(?)))
      )
        AND (linked_user_id IS NULL OR linked_user_id = ?)
      ORDER BY CASE WHEN COALESCE(remarks, '') LIKE 'Created automatically from an existing HOD user.%' THEN 1 ELSE 0 END, id ASC
      LIMIT 1
    `).get(
      legacyHod.employee_id || '', legacyHod.employee_id || '',
      legacyHod.email || '', legacyHod.email || '',
      legacyHod.id,
    ) as any;
    const generatedDuplicate = await db.prepare(`
      SELECT id FROM officials
      WHERE linked_user_id = ?
        AND COALESCE(remarks, '') LIKE 'Created automatically from an existing HOD user.%'
      LIMIT 1
    `).get(legacyHod.id) as any;

    if (!official) {
      await db.prepare(`
        INSERT INTO officials (full_name, employee_id, email, linked_user_id, status, remarks)
        VALUES (?, ?, ?, ?, 'Active', 'Created automatically from an existing HOD user.')
      `).run(
        legacyHod.full_name || legacyHod.email || 'Unnamed official',
        legacyHod.employee_id || null,
        legacyHod.email || null,
        legacyHod.id,
      );
      official = await db.prepare("SELECT id, linked_user_id, remarks FROM officials WHERE linked_user_id = ?").get(legacyHod.id) as any;
    }

    // A previous startup may already have generated the duplicate. Re-home
    // dependent records to the original official, then remove only that clearly
    // identified generated duplicate *before* linking the original record. The
    // linked_user_id column is unique, so reversing this order causes PostgreSQL
    // to reject the merge.
    if (generatedDuplicate && official && Number(generatedDuplicate.id) !== Number(official.id)) {
      await db.prepare("UPDATE official_responsibility_assignments SET official_id = ? WHERE official_id = ?").run(official.id, generatedDuplicate.id);
      await db.prepare("UPDATE space_assignments SET official_id = ? WHERE official_id = ?").run(official.id, generatedDuplicate.id);
      await db.prepare("DELETE FROM officials WHERE id = ?").run(generatedDuplicate.id);
    }
    if (official && !official.linked_user_id) {
      await db.prepare("UPDATE officials SET linked_user_id = ? WHERE id = ?").run(legacyHod.id, official.id);
    }
    const department = await db.prepare(`
      SELECT id, school_id, name FROM departments
      WHERE id = (SELECT department_id FROM user_department_assignments WHERE user_id = ? ORDER BY is_primary DESC, id ASC LIMIT 1)
         OR LOWER(TRIM(name)) = LOWER(TRIM(?))
      ORDER BY CASE WHEN id = (SELECT department_id FROM user_department_assignments WHERE user_id = ? ORDER BY is_primary DESC, id ASC LIMIT 1) THEN 0 ELSE 1 END
      LIMIT 1
    `).get(legacyHod.id, legacyHod.department || '', legacyHod.id) as any;
    if (!official || !department?.school_id) continue;
    const existingAssignment = await db.prepare(`
      SELECT id FROM official_responsibility_assignments
      WHERE assignment_kind = 'HOD' AND official_id = ? AND department_id = ?
      LIMIT 1
    `).get(official.id, department.id) as any;
    if (existingAssignment) continue;
    await db.prepare(`
      INSERT INTO official_responsibility_assignments (
        assignment_kind, user_id, official_id, designation_id, responsibility_title,
        scope_type, scope_name, school_id, department_id, status, remarks
      ) VALUES ('HOD', NULL, ?, ?, 'HOD', 'Department', ?, ?, ?, 'Active', ?)
    `).run(
      official.id,
      hodDesignation.id,
      department.name,
      department.school_id,
      department.id,
      'Migrated from the previous HOD user-management workflow.',
    );
  }
};

await makeOfficialResponsibilitiesIndependentOfLogin();
await makeDepartmentAllocationDepartmentOptional();
await migrateLegacyUserOfficials();

const normalizeStatusValue = (value: any) => value?.toString().trim().toLowerCase() || "";
const getCurrentScopedDate = () => getCampusDateTimeParts().date || new Date().toISOString().split("T")[0];
const isAssignmentActive = (assignment: any, today = getCurrentScopedDate()) => {
  const status = normalizeStatusValue(assignment?.status);
  if (status && !["active", "current"].includes(status)) return false;
  const validFrom = assignment?.valid_from?.toString().trim();
  const validUntil = assignment?.valid_until?.toString().trim();
  if (validFrom && validFrom > today) return false;
  if (validUntil && validUntil < today) return false;
  return true;
};

const getSchoolAssignmentsForUser = async (userId: string | number) => {
  const assignments = await db.prepare(`
    SELECT
      usa.*,
      s.name as school_name,
      s.school_id as school_code
    FROM user_school_assignments usa
    JOIN schools s ON usa.school_id = s.id
    WHERE usa.user_id = ?
    ORDER BY usa.is_primary DESC, usa.id ASC
  `).all(userId) as any[];
  const today = getCurrentScopedDate();
  return assignments.filter((assignment: any) => isAssignmentActive(assignment, today));
};

const getDepartmentAssignmentsForUser = async (userId: string | number) => {
  const assignments = await db.prepare(`
    SELECT
      uda.*,
      d.name as department_name,
      d.department_id as department_code,
      d.school_id as school_id
    FROM user_department_assignments uda
    JOIN departments d ON uda.department_id = d.id
    WHERE uda.user_id = ?
    ORDER BY uda.is_primary DESC, uda.id ASC
  `).all(userId) as any[];
  const today = getCurrentScopedDate();
  return assignments.filter((assignment: any) => isAssignmentActive(assignment, today));
};

const resolvePrimaryAssignment = (assignments: any[]) =>
  assignments.find((assignment: any) => Number(assignment?.is_primary) === 1)
  || assignments[0]
  || null;

const ensureUserSchoolAssignments = async (user: any) => {
  if (!user?.id) return [];

  let assignments = await getSchoolAssignmentsForUser(user.id);
  if (assignments.length > 0) return assignments;

  const legacySchool = user.school?.toString().trim();
  if (!legacySchool) return [];

  const school = await db.prepare(`
    SELECT id, name, school_id
    FROM schools
    WHERE CAST(id AS TEXT) = ?
       OR LOWER(TRIM(school_id)) = LOWER(TRIM(?))
       OR LOWER(TRIM(name)) = LOWER(TRIM(?))
  `).get(legacySchool, legacySchool, legacySchool) as any;
  if (!school) return [];

  await db.prepare(`
    INSERT INTO user_school_assignments (user_id, school_id, is_primary, status)
    VALUES (?, ?, 1, 'Active')
  `).run(user.id, school.id);

  assignments = await getSchoolAssignmentsForUser(user.id);
  return assignments;
};

const buildUserSchoolContext = async (user: any) => {
  const assignments = await ensureUserSchoolAssignments(user);
  const primaryAssignment = resolvePrimaryAssignment(assignments);
  const assignedSchoolIds = assignments
    .map((assignment: any) => assignment.school_id?.toString())
    .filter(Boolean);
  const assignedSchoolNames = assignments
    .map((assignment: any) => assignment.school_name?.toString().trim())
    .filter(Boolean);

  return {
    assignments,
    primaryAssignment,
    primarySchoolId: primaryAssignment?.school_id?.toString() || null,
    primarySchoolName: primaryAssignment?.school_name || user.school || null,
    assignedSchoolIds,
    assignedSchoolNames,
  };
};

const ensureUserDepartmentAssignments = async (user: any) => {
  if (!user?.id) return [];

  let assignments = await getDepartmentAssignmentsForUser(user.id);
  if (assignments.length > 0) return assignments;

  const legacyDepartment = user.department?.toString().trim();
  if (!legacyDepartment) return [];

  const department = await db.prepare(`
    SELECT id, name, department_id, school_id
    FROM departments
    WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
  `).get(legacyDepartment) as any;
  if (!department) return [];

  await db.prepare(`
    INSERT INTO user_department_assignments (user_id, department_id, is_primary, status)
    VALUES (?, ?, 1, 'Active')
  `).run(user.id, department.id);

  assignments = await getDepartmentAssignmentsForUser(user.id);
  return assignments;
};

const buildUserDepartmentContext = async (user: any) => {
  const assignments = await ensureUserDepartmentAssignments(user);
  const primaryAssignment = resolvePrimaryAssignment(assignments);
  const assignedDepartmentIds = assignments
    .map((assignment: any) => assignment.department_id?.toString())
    .filter(Boolean);
  const assignedDepartmentNames = assignments
    .map((assignment: any) => assignment.department_name?.toString().trim())
    .filter(Boolean);

  return {
    assignments,
    primaryAssignment,
    primaryDepartmentId: primaryAssignment?.department_id?.toString() || null,
    primaryDepartmentName: primaryAssignment?.department_name || user.department || null,
    assignedDepartmentIds,
    assignedDepartmentNames,
  };
};

const parseDelimitedValues = (value: any) => {
  if (Array.isArray(value)) return value.map(item => item?.toString().trim()).filter(Boolean);
  return value?.toString().split(/[;,]/).map((item: string) => item.trim()).filter(Boolean) || [];
};

const getTargetDepartmentIdsFromPayload = (payload: any) => Array.from(new Set([
  ...parseDelimitedValues(payload?.assigned_department_ids),
  payload?.primary_department_id?.toString?.() || "",
  payload?.department_id?.toString?.() || "",
].filter(Boolean)));

const getTargetDepartmentIdsFromUserRecord = async (user: any) => {
  const context = await buildUserDepartmentContext(user);
  return Array.from(new Set([
    ...context.assignedDepartmentIds,
    context.primaryDepartmentId || "",
  ].filter(Boolean)));
};

const getScopedActorDepartmentIds = (user: any) =>
  Array.from(getAccessibleDepartmentIdSet(user)).map((departmentId) => departmentId?.toString?.() || "").filter(Boolean);

const isCustomRole = async (role: any, activeOnly = false) => {
  const normalizedRole = normalizeRoleLabel(role);
  if (!normalizedRole) return false;
  const record = await db.prepare(
    `SELECT id FROM custom_roles WHERE LOWER(TRIM(role_name)) = LOWER(TRIM(?))${activeOnly ? " AND status = 'Active'" : ""}`,
  ).get(normalizedRole) as any;
  return !!record;
};

const canManageRoleCatalog = (role: any) => isAdminRole(role);
const canManageRoomClassificationCatalog = (role: any) => isAdminRole(role);
const canManageDesignationCatalog = (role: any) => isAdminRole(role) || normalizeRoleLabel(role) === "Dean (P&M)";
const canManageOfficialResponsibilities = (role: any) => isAdminRole(role) || normalizeRoleLabel(role) === "Dean (P&M)";
const ROOM_CATALOG_TABLES = new Set(["room_usage_categories", "room_type_catalog", "room_type_usage_mappings"]);
const DESIGNATION_CATALOG_TABLES = new Set(["functional_categories", "personnel_designations", "designation_category_mappings"]);
const OFFICIAL_RESPONSIBILITY_TABLES = new Set(["officials", "official_responsibility_assignments"]);
const isHodDesignationName = (value: any) => {
  const normalized = value?.toString().trim().toLowerCase().replace(/\./g, "") || "";
  return normalized === "hod" || normalized === "head of department";
};
const assertNotHodOfficialResponsibility = async (payload: any) => {
  const designationId = Number(payload?.designation_id);
  if (!Number.isInteger(designationId) || designationId <= 0) {
    throw new Error("Select a valid designation for the responsibility assignment.");
  }
  const designation = await db.prepare("SELECT designation_name FROM personnel_designations WHERE id = ?").get(designationId) as any;
  if (!designation) throw new Error("The selected designation was not found.");
  if (isHodDesignationName(designation.designation_name)) {
    throw new Error("Use HOD Management for Head of Department assignments so department approvals and allocations remain accurate.");
  }
};
const assertHodResponsibility = async (payload: any) => {
  const designationId = Number(payload?.designation_id);
  if (!Number.isInteger(designationId) || designationId <= 0) {
    throw new Error("Select the active HOD designation.");
  }
  const designation = await db.prepare("SELECT designation_name, status FROM personnel_designations WHERE id = ?").get(designationId) as any;
  if (!designation || designation.status !== "Active" || !isHodDesignationName(designation.designation_name)) {
    throw new Error("HOD Management requires the active HOD designation from Designation Catalog.");
  }
  if (!payload?.official_id || !payload?.school_id || !payload?.department_id) {
    throw new Error("Select an Official, School, and Department for the HOD assignment.");
  }
  const department = await db.prepare("SELECT school_id FROM departments WHERE id = ?").get(payload.department_id) as any;
  if (!department || Number(department.school_id) !== Number(payload.school_id)) {
    throw new Error("The selected Department does not belong to the selected School.");
  }
  payload.assignment_kind = "HOD";
  payload.scope_type = "Department";
  payload.scope_name = payload.scope_name || "";
};

const normalizeOfficialResponsibilityPayload = async (payload: any) => {
  const next = { ...(payload || {}) };
  if (!next.official_id && next.user_id) {
    const linkedOfficial = await db.prepare("SELECT id FROM officials WHERE linked_user_id = ?").get(next.user_id) as any;
    if (linkedOfficial) next.official_id = linkedOfficial.id;
  }
  if (!next.official_id) {
    throw new Error("Select an Official Directory record for this responsibility.");
  }
  const official = await db.prepare("SELECT id FROM officials WHERE id = ?").get(next.official_id) as any;
  if (!official) {
    throw new Error("The selected official was not found in Official Directory.");
  }
  next.user_id = null;
  return next;
};

const canActorManageExistingUser = async (actor: any, targetUser: any) => {
  const policy = getUserManagementPolicy(actor);
  if (!policy || !targetUser) return false;
  const targetRole = normalizeRoleLabel(targetUser.role);
  if (!policy.creatableRoleSet.has(targetRole) && !(isAdminRole(actor?.role) && await isCustomRole(targetRole))) return false;
  if (!policy.scopedToDepartment) return true;
  const actorDepartmentIds = getScopedActorDepartmentIds(actor);
  const targetDepartmentIds = await getTargetDepartmentIdsFromUserRecord(targetUser);
  return targetDepartmentIds.length > 0 && targetDepartmentIds.some((departmentId) => actorDepartmentIds.includes(departmentId));
};

const assertActorCanManageUserPayload = async (actor: any, payload: any, existingUser?: any) => {
  const policy = getUserManagementPolicy(actor);
  if (!policy) {
    throw new Error("You do not have permission to manage users.");
  }
  const targetRole = normalizeRoleLabel(payload?.role || existingUser?.role);
  const keepsExistingRole = !!existingUser && normalizeRoleLabel(existingUser.role) === targetRole;
  if (!policy.creatableRoleSet.has(targetRole) && !(isAdminRole(actor?.role) && await isCustomRole(targetRole, !keepsExistingRole))) {
    throw new Error("You can only create or manage subordinate roles allowed for your account.");
  }
  if (!policy.scopedToDepartment) return;
  const actorDepartmentIds = getScopedActorDepartmentIds(actor);
  const targetDepartmentIds = getTargetDepartmentIdsFromPayload(payload);
  if (targetDepartmentIds.length === 0 || !targetDepartmentIds.some((departmentId) => actorDepartmentIds.includes(departmentId))) {
    throw new Error("You can manage users only inside your assigned department.");
  }
};

const buildUserManagementRow = async (user: any) => {
  const sessionUser = await getUserSessionPayload(user);
  return {
    ...user,
    role: normalizeRoleLabel(user?.role),
    school: sessionUser.school || null,
    primary_school_id: sessionUser.primary_school_id,
    primary_school: sessionUser.primary_school,
    assigned_school_ids: sessionUser.assigned_school_ids.join(","),
    assigned_schools: sessionUser.assigned_schools.join(", "),
    department: sessionUser.department || null,
    primary_department_id: sessionUser.primary_department_id,
    primary_department: sessionUser.primary_department,
    assigned_department_ids: sessionUser.assigned_department_ids.join(","),
    assigned_departments: sessionUser.assigned_departments.join(", "),
  };
};

const resolveSchoolRecordsFromValues = async (values: string[]) => {
  const resolvedSchools: any[] = [];
  for (const value of values) {
    const school = await db.prepare(`
      SELECT id, name, school_id
      FROM schools
      WHERE CAST(id AS TEXT) = ?
         OR LOWER(TRIM(school_id)) = LOWER(TRIM(?))
         OR LOWER(TRIM(name)) = LOWER(TRIM(?))
    `).get(value, value, value) as any;
    if (!school) {
      throw new Error(`Could not match school assignment "${value}".`);
    }
    if (!resolvedSchools.some((item) => item.id === school.id)) {
      resolvedSchools.push(school);
    }
  }
  return resolvedSchools;
};

const resolveDepartmentRecordsFromValues = async (values: string[]) => {
  const resolvedDepartments: any[] = [];
  for (const value of values) {
    const department = await db.prepare(`
      SELECT id, name, department_id, school_id
      FROM departments
      WHERE CAST(id AS TEXT) = ?
         OR LOWER(TRIM(department_id)) = LOWER(TRIM(?))
         OR LOWER(TRIM(name)) = LOWER(TRIM(?))
    `).get(value, value, value) as any;
    if (!department) {
      throw new Error(`Could not match department assignment "${value}".`);
    }
    if (!resolvedDepartments.some((item) => item.id === department.id)) {
      resolvedDepartments.push(department);
    }
  }
  return resolvedDepartments;
};

const syncUserSchoolAssignments = async (userId: string | number, payload: any) => {
  const explicitIds = parseDelimitedValues(payload.assigned_school_ids);
  const explicitNames = parseDelimitedValues(payload.assigned_schools);
  const legacySchool = payload.school?.toString().trim();
  const primaryCandidate = payload.primary_school_id?.toString().trim()
    || payload.primary_school?.toString().trim()
    || payload.school?.toString().trim()
    || "";
  const requestedValues = Array.from(new Set([
    ...explicitIds,
    ...explicitNames,
    ...(legacySchool ? [legacySchool] : []),
  ]));

  if (requestedValues.length === 0) {
    await db.prepare("DELETE FROM user_school_assignments WHERE user_id = ?").run(userId);
    return [];
  }

  const resolvedAssignments = await resolveSchoolRecordsFromValues(requestedValues);
  let primarySchoolId = resolvedAssignments[0]?.id || null;
  if (primaryCandidate) {
    const normalizedPrimaryCandidate = primaryCandidate.toLowerCase();
    const matchedPrimary = resolvedAssignments.find((school) =>
      school.id?.toString() === primaryCandidate
      || school.school_id?.toString().trim().toLowerCase() === normalizedPrimaryCandidate
      || school.name?.toString().trim().toLowerCase() === normalizedPrimaryCandidate
    );
    if (matchedPrimary) primarySchoolId = matchedPrimary.id;
  }

  await db.prepare("DELETE FROM user_school_assignments WHERE user_id = ?").run(userId);
  for (const school of resolvedAssignments) {
    await db.prepare(`
      INSERT INTO user_school_assignments (user_id, school_id, is_primary, status)
      VALUES (?, ?, ?, 'Active')
    `).run(userId, school.id, school.id === primarySchoolId ? 1 : 0);
  }

  return getSchoolAssignmentsForUser(userId);
};

const syncUserDepartmentAssignments = async (userId: string | number, payload: any) => {
  const explicitIds = parseDelimitedValues(payload.assigned_department_ids);
  const explicitNames = parseDelimitedValues(payload.assigned_departments);
  const legacyDepartment = payload.department?.toString().trim();
  const primaryCandidate = payload.primary_department_id?.toString().trim()
    || payload.primary_department?.toString().trim()
    || payload.department?.toString().trim()
    || "";
  const requestedValues = Array.from(new Set([
    ...explicitIds,
    ...explicitNames,
    ...(legacyDepartment ? [legacyDepartment] : []),
  ]));

  if (requestedValues.length === 0) {
    await db.prepare("DELETE FROM user_department_assignments WHERE user_id = ?").run(userId);
    return [];
  }

  const resolvedAssignments = await resolveDepartmentRecordsFromValues(requestedValues);

  let primaryDepartmentId = resolvedAssignments[0]?.id || null;
  if (primaryCandidate) {
    const matchedPrimary = resolvedAssignments.find((department) =>
      department.id?.toString() === primaryCandidate
      || department.department_id?.toString().trim().toLowerCase() === primaryCandidate.toLowerCase()
      || department.name?.toString().trim().toLowerCase() === primaryCandidate.toLowerCase()
    );
    if (matchedPrimary) primaryDepartmentId = matchedPrimary.id;
  }

  await db.prepare("DELETE FROM user_department_assignments WHERE user_id = ?").run(userId);
  for (const department of resolvedAssignments) {
    await db.prepare(`
      INSERT INTO user_department_assignments (user_id, department_id, is_primary, status)
      VALUES (?, ?, ?, 'Active')
    `).run(userId, department.id, department.id === primaryDepartmentId ? 1 : 0);
  }

  return getDepartmentAssignmentsForUser(userId);
};

const ROOM_TYPE_MATCH_ORDER = [
  "Admin Office",
  "Auditorium",
  "Mini Auditorium",
  "Board Room",
  "Cafeteria",
  "Classroom",
  "Classroom Lab",
  "Common Room",
  "Computer Lab",
  "Conference Room",
  "Corridor",
  "Dean Office",
  "DFA Office",
  "Electrical Room",
  "Emergency Exit",
  "Entrance",
  "Exam Hall",
  "Examination Section",
  "Exit",
  "Faculty Room",
  "Gym",
  "HOD Cabin",
  "Lab",
  "Language Lab",
  "Lecture Hall",
  "Library",
  "Lounge",
  "Main Entrance",
  "Maintenance Room",
  "Medical Room",
  "Meeting Room",
  "Multipurpose Classroom",
  "Multipurpose Lab",
  "Multipurpose Lecture Hall",
  "Multipurpose Room",
  "Office",
  "Pantry",
  "Placement Assessment Hall",
  "Reading Room",
  "Reception",
  "Records Room",
  "Research Lab",
  "Restroom",
  "Security Room",
  "Seminar Hall",
  "Server Room",
  "Smart Classroom",
  "Sports Room",
  "Staff Room",
  "Staircase",
  "Store",
  "Student Activity Room",
  "Studio",
  "Tutorial Room",
  "Utility",
  "Waiting Area",
  "Workshop",
].sort((left, right) => right.toLowerCase().length - left.toLowerCase().length);

const normalizeRoomTypeValue = (value: any) => {
  const normalized = value?.toString().trim().toLowerCase();
  if (!normalized) return "";
  if (["class", "classroom", "classrooms", "class room", "class rooms"].includes(normalized)) return "Classroom";
  if (["smart class", "smart classroom"].includes(normalized)) return "Smart Classroom";
  if (["lecture theatre", "lecture theater", "lecture hall"].includes(normalized)) return "Lecture Hall";
  if (["tutorial", "tutorial room"].includes(normalized)) return "Tutorial Room";
  if (["mini auditorium", "mini auditoriums", "mini-auditorium", "mini-auditoriums"].includes(normalized)) return "Mini Auditorium";
  if (["auditorium", "auditoriums"].includes(normalized)) return "Auditorium";
  if (["seminar hall", "seminar halls"].includes(normalized)) return "Seminar Hall";
  if (["exam hall", "examination hall"].includes(normalized)) return "Exam Hall";
  if (["placement assessment hall", "placement assessment", "placement hall", "assessment hall", "placement test hall", "placement exam hall"].includes(normalized)) return "Placement Assessment Hall";
  if (["multipurpose room", "multi purpose room", "multi-purpose room", "multipurpose hall", "multi purpose hall", "multi-purpose hall"].includes(normalized)) return "Multipurpose Room";
  if (["multipurpose classroom", "multi purpose classroom", "multi-purpose classroom"].includes(normalized)) return "Multipurpose Classroom";
  if (["multipurpose lecture hall", "multi purpose lecture hall", "multi-purpose lecture hall", "lecture hall lab", "lecture hall/lab"].includes(normalized)) return "Multipurpose Lecture Hall";
  if (["classroom lab", "classroom laboratory", "classroom cum lab", "classroom/lab", "class room lab", "class room laboratory"].includes(normalized)) return "Classroom Lab";
  if (["multipurpose lab", "multi purpose lab", "multi-purpose lab"].includes(normalized)) return "Multipurpose Lab";
  if (normalized === "restroom" || normalized === "restrooms") return "Restroom";
  if (normalized === "lab" || normalized === "laboratory") return "Lab";
  if (["computer lab", "computer laboratory"].includes(normalized)) return "Computer Lab";
  if (["research lab", "research laboratory"].includes(normalized)) return "Research Lab";
  if (["language lab", "language laboratory"].includes(normalized)) return "Language Lab";
  if (["reading room", "reading hall"].includes(normalized)) return "Reading Room";
  if (["faculty room", "faculty cabin"].includes(normalized)) return "Faculty Room";
  if (["staff room"].includes(normalized)) return "Staff Room";
  if (["hod cabin", "hod room", "head room"].includes(normalized)) return "HOD Cabin";
  if (["dean office", "dean room"].includes(normalized)) return "Dean Office";
  if (["dfa office", "d f a office", "director of financial affairs office", "director finance and administration office"].includes(normalized)) return "DFA Office";
  if (["admin office", "administration office"].includes(normalized)) return "Admin Office";
  if (["examination section", "exam section", "examination cell", "exam cell"].includes(normalized)) return "Examination Section";
  if (["entrance", "entry", "entry point"].includes(normalized)) return "Entrance";
  if (["main entrance", "main entry"].includes(normalized)) return "Main Entrance";
  if (["emergency exit", "fire exit"].includes(normalized)) return "Emergency Exit";
  if (["exit", "exit point"].includes(normalized)) return "Exit";
  if (["corridor", "passage", "passageway"].includes(normalized)) return "Corridor";
  if (["staircase", "stairs", "stairway"].includes(normalized)) return "Staircase";
  if (["meeting room"].includes(normalized)) return "Meeting Room";
  if (["board room", "boardroom"].includes(normalized)) return "Board Room";
  if (["waiting area", "waiting room"].includes(normalized)) return "Waiting Area";
  if (["common room"].includes(normalized)) return "Common Room";
  if (["store", "store room", "storage room"].includes(normalized)) return "Store";
  if (["records room", "record room"].includes(normalized)) return "Records Room";
  if (["server room"].includes(normalized)) return "Server Room";
  if (["electrical room", "electric room"].includes(normalized)) return "Electrical Room";
  if (["maintenance room"].includes(normalized)) return "Maintenance Room";
  if (["medical room", "sick room", "first aid room"].includes(normalized)) return "Medical Room";
  if (["security room", "guard room"].includes(normalized)) return "Security Room";
  if (["sports room", "sports hall"].includes(normalized)) return "Sports Room";
  if (["student activity room", "student activities room", "student activity hall", "student activities hall", "student activity centre", "student activity center"].includes(normalized)) return "Student Activity Room";
  const prefixedMatch = ROOM_TYPE_MATCH_ORDER.find((option) => {
    const normalizedOption = option.toLowerCase();
    return (
      normalized === normalizedOption ||
      normalized.startsWith(`${normalizedOption} -`) ||
      normalized.startsWith(`${normalizedOption}:`) ||
      normalized.startsWith(`${normalizedOption}/`)
    );
  });
  if (prefixedMatch) return prefixedMatch;
  return value?.toString().trim() || "";
};

const normalizeRestroomTypeValue = (value: any) => {
  const normalized = value?.toString().trim().toLowerCase();
  if (!normalized) return "";
  if (normalized === "male" || normalized === "boys" || normalized === "men") return "Male";
  if (normalized === "female" || normalized === "girls" || normalized === "women") return "Female";
  if (["unisex", "all gender", "all-gender"].includes(normalized)) return "Unisex";
  if (["accessible", "accessible restroom", "accessible toilet", "pwd", "p w d", "person with disability", "persons with disabilities", "physically disabled", "physically handicapped", "divyang", "divyang friendly", "divyang-friendly"].includes(normalized)) return "Accessible / PwD";
  if (["private", "private restroom", "private / attached", "attached restroom"].includes(normalized)) return "Private / Attached";
  if (normalized === "unspecified") return "Unspecified";
  return value?.toString().trim() || "";
};

const normalizeRoomLayoutValue = (value: any) => {
  const normalized = value?.toString().trim().toLowerCase();
  if (!normalized) return "Normal";
  if (["split parent", "split room", "split"].includes(normalized)) return "Split Parent";
  if (["split child", "split section", "section"].includes(normalized)) return "Split Child";
  if (["inside parent", "room inside", "contains room", "room inside parent"].includes(normalized)) return "Inside Parent";
  if (["inside child", "inside room", "child room"].includes(normalized)) return "Inside Child";
  if (["shared", "shared room", "multi entrance room", "multi-entrance room", "multiple entrance room", "multiple door room", "multi door room", "multi-door room"].includes(normalized)) return "Shared Room";
  return ["Normal", "Shared Room", "Split Parent", "Split Child", "Inside Parent", "Inside Child"].find(option => option.toLowerCase() === normalized) || value?.toString().trim() || "Normal";
};

const HIERARCHY_PARENT_ROOM_LAYOUTS = ["Split Parent", "Inside Parent"];
const HIERARCHY_CHILD_ROOM_LAYOUTS = ["Split Child", "Inside Child"];
const HIERARCHY_ROOM_LAYOUTS = [...HIERARCHY_PARENT_ROOM_LAYOUTS, ...HIERARCHY_CHILD_ROOM_LAYOUTS];
const normalizeUsageCategoryValue = (value: any, roomType?: any) => {
  const normalized = value?.toString().trim().toLowerCase();
  const options = ["Access", "Administration", "Dining", "Examination", "Healthcare", "Lab Work", "Meeting", "Multipurpose", "Office", "Restricted", "Restroom", "Security", "Sports", "Storage", "Teaching", "Utility"];
  if (normalized) {
    if (["exam", "exams", "examination", "examination section", "exam section", "examination cell", "exam cell"].includes(normalized)) return "Examination";
    return options.find(option => option.toLowerCase() === normalized) || value?.toString().trim() || null;
  }

  const normalizedRoomType = normalizeRoomTypeValue(roomType);
  if (["Multipurpose Room", "Multipurpose Classroom", "Multipurpose Lecture Hall", "Classroom Lab", "Multipurpose Lab"].includes(normalizedRoomType)) return "Multipurpose";
  if (normalizedRoomType === "Student Activity Room") return "Multipurpose";
  if (["Lab", "Computer Lab", "Research Lab", "Language Lab", "Workshop", "Studio"].includes(normalizedRoomType)) return "Lab Work";
  if (["Classroom", "Smart Classroom", "Lecture Hall", "Tutorial Room", "Seminar Hall", "Auditorium", "Mini Auditorium", "Exam Hall", "Library", "Reading Room"].includes(normalizedRoomType)) return "Teaching";
  if (normalizedRoomType === "Placement Assessment Hall") return "Examination";
  if (["Conference Room", "Meeting Room", "Board Room"].includes(normalizedRoomType)) return "Meeting";
  if (["Office", "Faculty Room", "Staff Room", "HOD Cabin", "Dean Office", "DFA Office"].includes(normalizedRoomType)) return "Office";
  if (normalizedRoomType === "Examination Section") return "Examination";
  if (["Admin Office", "Reception", "Waiting Area"].includes(normalizedRoomType)) return "Administration";
  if (["Entrance", "Main Entrance", "Emergency Exit", "Exit", "Corridor", "Staircase"].includes(normalizedRoomType)) return "Access";
  if (["Store", "Records Room"].includes(normalizedRoomType)) return "Storage";
  if (normalizedRoomType === "Restroom") return "Restroom";
  if (["Utility", "Server Room", "Electrical Room", "Maintenance Room"].includes(normalizedRoomType)) return "Utility";
  if (["Pantry", "Cafeteria"].includes(normalizedRoomType)) return "Dining";
  if (normalizedRoomType === "Medical Room") return "Healthcare";
  if (["Sports Room", "Gym"].includes(normalizedRoomType)) return "Sports";
  if (normalizedRoomType === "Security Room") return "Security";
  return null;
};

const normalizeBooleanLikeValue = (value: any, defaultValue = true) => {
  if (value === undefined || value === null || value === "") return defaultValue;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;

  const normalized = value?.toString().trim().toLowerCase();
  if (["yes", "y", "true", "1", "bookable", "available"].includes(normalized)) return true;
  if (["no", "n", "false", "0", "not bookable", "internal only", "internal"].includes(normalized)) return false;
  return defaultValue;
};

const NON_CAPACITY_ROOM_TYPE_VALUES = [
  "Office",
  "Faculty Room",
  "Staff Room",
  "HOD Cabin",
  "Dean Office",
  "DFA Office",
  "Admin Office",
  "Examination Section",
  "Reception",
  "Library",
  "Reading Room",
  "Waiting Area",
  "Common Room",
  "Lounge",
  "Pantry",
  "Cafeteria",
  "Store",
  "Records Room",
  "Server Room",
  "Electrical Room",
  "Maintenance Room",
  "Utility",
  "Restroom",
  "Medical Room",
  "Security Room",
  "Entrance",
  "Main Entrance",
  "Emergency Exit",
  "Exit",
  "Corridor",
  "Staircase",
];
const isNonCapacityRoomType = (roomType: any) =>
  NON_CAPACITY_ROOM_TYPE_VALUES.includes(normalizeRoomTypeValue(roomType));
const CAPACITY_ROOM_TYPE_VALUES = [
  "Classroom",
  "Smart Classroom",
  "Lecture Hall",
  "Tutorial Room",
  "Seminar Hall",
  "Conference Room",
  "Auditorium",
  "Mini Auditorium",
  "Exam Hall",
  "Placement Assessment Hall",
  "Multipurpose Room",
  "Multipurpose Classroom",
  "Multipurpose Lecture Hall",
  "Classroom Lab",
  "Multipurpose Lab",
  "Lab",
  "Computer Lab",
  "Research Lab",
  "Language Lab",
  "Workshop",
  "Studio",
  "Meeting Room",
  "Board Room",
  "Sports Room",
  "Gym",
  "Student Activity Room",
];
const isCapacityRoomType = (roomType: any) =>
  CAPACITY_ROOM_TYPE_VALUES.includes(normalizeRoomTypeValue(roomType));
const BOOKABLE_ROOM_TYPE_VALUES = [
  "Classroom",
  "Smart Classroom",
  "Lecture Hall",
  "Tutorial Room",
  "Seminar Hall",
  "Conference Room",
  "Auditorium",
  "Mini Auditorium",
  "Exam Hall",
  "Placement Assessment Hall",
  "Multipurpose Room",
  "Multipurpose Classroom",
  "Multipurpose Lecture Hall",
  "Classroom Lab",
  "Multipurpose Lab",
  "Lab",
  "Computer Lab",
  "Research Lab",
  "Language Lab",
  "Workshop",
  "Studio",
  "Meeting Room",
  "Board Room",
  "Sports Room",
  "Gym",
  "Student Activity Room",
];
const BOOKABLE_USAGE_CATEGORY_VALUES = ["Teaching", "Lab Work", "Multipurpose", "Meeting"];
const ROOM_ALIAS_PLACEHOLDER_VALUES = new Set(["-", "--", "---", "n/a", "na", "none", "null", "nil"]);
const normalizeRoomAliases = (value: any) => Array.from(new Set(
  value?.toString()
    .split(/[\n,;|/]+/)
    .map((alias: string) => alias.trim())
    .filter((alias: string) => alias.length > 0 && !ROOM_ALIAS_PLACEHOLDER_VALUES.has(normalizeDuplicateValue(alias))) || []
)).join(", ");

const getRoomAliasTokens = (value: any) =>
  normalizeRoomAliases(value)
    .split(",")
    .map((alias: string) => normalizeDuplicateValue(alias))
    .filter(Boolean);

const normalizeRoomLookupValue = (value: any) =>
  value?.toString().trim().toLowerCase().replace(/\s+/g, " ") || "";

const getRoomLookupVariants = (value: any) => {
  const base = normalizeRoomLookupValue(value);
  if (!base) return [] as string[];

  const variants = new Set<string>([base]);
  const withoutPrefix = base
    .replace(/\b(?:room|r)\s*\.?\s*(?:no|number)?\.?\s*[:\-]?\s*/g, "")
    .trim();

  if (withoutPrefix) {
    variants.add(withoutPrefix);
  }

  const normalizedSeparators = withoutPrefix
    .replace(/\s*&\s*/g, " & ")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s+/g, " ")
    .trim();

  if (normalizedSeparators) {
    variants.add(normalizedSeparators);
  }

  const compact = normalizedSeparators.replace(/[^a-z0-9]/g, "");
  if (compact.length >= 3) {
    variants.add(compact);
  }

  const withoutLeadingZeros = normalizedSeparators.match(/^0*(\d+[a-z]?)$/i)?.[1]?.toLowerCase();
  if (withoutLeadingZeros) {
    variants.add(withoutLeadingZeros);
  }

  return Array.from(variants).filter(Boolean);
};

const getAvailabilityRoomLookupVariants = (room: any) => {
  const variants = new Set<string>();
  [
    room?.room_id,
    room?.room_number,
    room?.room_name,
    room?.lab_name,
    room?.room_section_name,
    ...(getRoomAliasTokens(room?.room_aliases) || []),
  ].forEach((value: any) => {
    getRoomLookupVariants(value).forEach((variant) => variants.add(variant));
  });
  return variants;
};

const isReservableRoomRecord = (room: any) => {
  if (!room) return false;
  if (room.status && room.status !== "Available") return false;
  if (room.is_bookable === 0) return false;
  const roomType = normalizeRoomTypeValue(room.room_type);
  if (isNonCapacityRoomType(roomType)) return false;
  const usageCategory = normalizeUsageCategoryValue(room.usage_category, roomType);
  return BOOKABLE_ROOM_TYPE_VALUES.includes(roomType) || BOOKABLE_USAGE_CATEGORY_VALUES.includes(usageCategory || "");
};

const normalizeRoomPayload = (payload: any) => {
  const nextPayload = { ...payload };
  nextPayload.room_type = normalizeRoomTypeValue(nextPayload.room_type);
  nextPayload.room_aliases = normalizeRoomAliases(nextPayload.room_aliases) || null;
  nextPayload.room_name = nextPayload.room_name?.toString().trim() || null;
  nextPayload.lab_name = nextPayload.lab_name?.toString().trim() || nextPayload.room_section_name?.toString().trim() || null;
  nextPayload.restroom_type = normalizeRestroomTypeValue(nextPayload.restroom_type) || null;
  nextPayload.parent_room_id = nextPayload.parent_room_id ? Number(nextPayload.parent_room_id) : null;
  nextPayload.room_layout = normalizeRoomLayoutValue(nextPayload.room_layout);
  nextPayload.sub_room_count = nextPayload.sub_room_count === "" || nextPayload.sub_room_count == null ? null : Math.max(0, parseInt(nextPayload.sub_room_count, 10) || 0);
  nextPayload.room_section_name = nextPayload.room_section_name?.toString().trim() || null;
  nextPayload.usage_category = normalizeUsageCategoryValue(nextPayload.usage_category, nextPayload.room_type);
  nextPayload.is_bookable = normalizeBooleanLikeValue(nextPayload.is_bookable, true) ? 1 : 0;
  nextPayload.capacity = isCapacityRoomType(nextPayload.room_type) ? parseInt(nextPayload.capacity, 10) || 0 : 0;

  if (isNonCapacityRoomType(nextPayload.room_type)) {
    nextPayload.is_bookable = 0;
    nextPayload.capacity = 0;
  }

  if (!HIERARCHY_ROOM_LAYOUTS.includes(nextPayload.room_layout)) {
    nextPayload.parent_room_id = null;
    nextPayload.sub_room_count = null;
    nextPayload.room_section_name = null;
  } else if (HIERARCHY_PARENT_ROOM_LAYOUTS.includes(nextPayload.room_layout)) {
    nextPayload.parent_room_id = null;
  } else if (HIERARCHY_CHILD_ROOM_LAYOUTS.includes(nextPayload.room_layout)) {
    nextPayload.room_name = null;
    nextPayload.sub_room_count = null;
  }

  if (HIERARCHY_CHILD_ROOM_LAYOUTS.includes(nextPayload.room_layout) && !nextPayload.parent_room_id) {
    throw new Error("Please select a parent room for split child or inside child rooms.");
  }

  if (nextPayload.parent_room_id && !HIERARCHY_CHILD_ROOM_LAYOUTS.includes(nextPayload.room_layout)) {
    nextPayload.room_layout = nextPayload.room_layout === "Split Parent" ? "Split Child" : "Inside Child";
  }

  if (HIERARCHY_ROOM_LAYOUTS.includes(nextPayload.room_layout) && !nextPayload.room_section_name) {
    throw new Error("Sub room name is required for split or inside room layouts.");
  }

  if (HIERARCHY_PARENT_ROOM_LAYOUTS.includes(nextPayload.room_layout) && (!nextPayload.sub_room_count || nextPayload.sub_room_count <= 0)) {
    throw new Error("Sub room count must be greater than zero for split parent or inside parent rooms.");
  }

  if (nextPayload.room_type === "Lab") {
    if (!nextPayload.lab_name) {
      throw new Error("Lab name is required when the room type is Lab.");
    }
    if (!nextPayload.room_name) {
      nextPayload.room_name = nextPayload.lab_name;
    }
    nextPayload.restroom_type = null;
  } else if (nextPayload.room_type === "Restroom") {
    nextPayload.lab_name = null;
  } else {
    nextPayload.lab_name = null;
    nextPayload.restroom_type = null;
  }

  if (!HIERARCHY_CHILD_ROOM_LAYOUTS.includes(nextPayload.room_layout) && !nextPayload.room_name && nextPayload.room_section_name) {
    nextPayload.room_name = nextPayload.room_section_name;
  }

  if (isCapacityRoomType(nextPayload.room_type) && nextPayload.capacity <= 0) {
    throw new Error("Capacity is required for all bookable teaching, event, meeting, sports, and lab room types.");
  }

  return nextPayload;
};

const validateRoomHierarchy = async (room: any, excludeId?: string | number) => {
  if (!room?.parent_room_id) return null;

  if (excludeId && room.parent_room_id?.toString() === excludeId.toString()) {
    return "A room cannot be inside itself.";
  }

  const parentRoom = await db.prepare("SELECT id, floor_id FROM rooms WHERE id = ?").get(room.parent_room_id) as any;
  if (!parentRoom) return "Please select a valid parent room.";
  if (parentRoom.floor_id?.toString() !== room.floor_id?.toString()) {
    return "The parent room must be on the same floor.";
  }

  return null;
};

const findRecordById = (records: any[], id: any) => {
  if (id == null || id === "") return null;
  return (Array.isArray(records) ? records : []).find(record => idsEqual(record?.id, id)) || null;
};

// An active building-level assignment to the Chancellor makes that building
// exclusive for the overlapping dates; other officials and room assignments do not.
const getChancellorBuildingIds = async (date: string) => {
  const rows = await db.prepare(`
    SELECT sa.building_id, sa.start_date, sa.end_date, ora.effective_from, ora.effective_to
    FROM space_assignments sa
    JOIN official_responsibility_assignments ora ON ora.official_id = sa.official_id
    JOIN personnel_designations pd ON pd.id = ora.designation_id
    WHERE sa.assignee_type = 'Official' AND sa.scope_type = 'Building'
      AND COALESCE(sa.exclusive_to_chancellor, 0) = 1
      AND LOWER(TRIM(sa.status)) = 'active'
      AND LOWER(TRIM(ora.status)) = 'active'
      AND LOWER(TRIM(pd.status)) = 'active'
      AND LOWER(TRIM(pd.designation_name)) = 'chancellor'
  `).all() as any[];
  const inRange = (from: any, to: any) => {
    const start = assignmentCalendarDate(from), end = assignmentCalendarDate(to);
    // Invalid bounds are treated as unbounded to avoid silently allowing bookings.
    return (!start || start <= date) && (!end || end >= date);
  };
  return new Set(rows.filter(row => inRange(row.start_date, row.end_date) && inRange(row.effective_from, row.effective_to)).map(row => String(row.building_id)));
};

const getBuildingBookingRestriction = async (roomId: any, date: any) => {
  if (!roomId) return null;
  const room = await db.prepare(`SELECT b.building_id, building.booking_policy FROM rooms r JOIN floors f ON f.id = r.floor_id JOIN blocks b ON b.id = f.block_id JOIN buildings building ON building.id = b.building_id WHERE r.id = ?`).get(roomId) as any;
  if (room?.booking_policy === 'inventory_only') return "This building is designated for inventory and shared use only; its rooms are not bookable.";
  const bookingDate = normalizeIsoDate(date);
  if (!room || !bookingDate) return null;
  return (await getChancellorBuildingIds(bookingDate)).has(String(room.building_id))
    ? "This building is exclusively assigned to the Chancellor and its rooms are not bookable."
    : null;
};

const getBookableRoomError = async (roomId: any, context?: BulkImportContext) => {
  if (!roomId) return null;
  const cacheKey = roomId.toString();
  if (context?.roomBookableErrorByRoomId.has(cacheKey)) {
    return context.roomBookableErrorByRoomId.get(cacheKey) || null;
  }
  let room = context?.roomById.get(cacheKey) || null;
  if (!room) {
    room = await db.prepare("SELECT id, room_number, room_type, usage_category, is_bookable, status FROM rooms WHERE id = ?").get(roomId) as any;
    if (room) {
      context?.roomById.set(cacheKey, room);
    }
  }
  if (!room) {
    context?.roomBookableErrorByRoomId.set(cacheKey, "Please select a valid room.");
    return "Please select a valid room.";
  }
  if (room.is_bookable === 0) {
    const message = `Room ${room.room_number} is marked as not bookable.`;
    context?.roomBookableErrorByRoomId.set(cacheKey, message);
    return message;
  }
  if (room.status && room.status !== "Available") {
    const message = `Room ${room.room_number} is not available.`;
    context?.roomBookableErrorByRoomId.set(cacheKey, message);
    return message;
  }
  const roomType = normalizeRoomTypeValue(room.room_type);
  if (isNonCapacityRoomType(roomType)) {
    const message = `Room ${room.room_number} cannot be booked because ${roomType} is a non-bookable room type.`;
    context?.roomBookableErrorByRoomId.set(cacheKey, message);
    return message;
  }
  const usageCategory = normalizeUsageCategoryValue(room.usage_category, roomType);
  if (!BOOKABLE_ROOM_TYPE_VALUES.includes(roomType) && !BOOKABLE_USAGE_CATEGORY_VALUES.includes(usageCategory || "")) {
    const message = `Room ${room.room_number} cannot be booked because its room type or usage category is not bookable.`;
    context?.roomBookableErrorByRoomId.set(cacheKey, message);
    return message;
  }
  context?.roomBookableErrorByRoomId.set(cacheKey, null);
  return null;
};

const allowsBlankAttachedRestroomType = async (room: any) => {
  if (normalizeRoomTypeValue(room?.room_type) !== "Restroom") return false;
  if (!HIERARCHY_CHILD_ROOM_LAYOUTS.includes(normalizeRoomLayoutValue(room?.room_layout))) return false;
  if (!room?.parent_room_id) return false;
  return true;
};

const getRestroomValidationError = async (room: any) => {
  if (normalizeRoomTypeValue(room?.room_type) !== "Restroom") return null;
  if (["Male", "Female", "Unisex", "Accessible / PwD", "Unspecified"].includes(room?.restroom_type || "")) return null;
  if (await allowsBlankAttachedRestroomType(room)) {
    if (!room?.restroom_type || room.restroom_type === "Private / Attached") return null;
  }
  return "Please choose Male, Female, Unisex, Accessible / PwD, or Unspecified for the restroom. Private / Attached is allowed for an attached child restroom with a parent room.";
};

const getCurrentIndiaDate = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const normalizeIsoDate = (value: any) => {
  const trimmed = value?.toString().trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const dayFirstMatch = trimmed.match(/^(\d{1,2})[-\/\s](\d{1,2})[-\/\s](\d{4})$/);
  if (dayFirstMatch) {
    const [, dayRaw, monthRaw, year] = dayFirstMatch;
    const day = dayRaw.padStart(2, "0");
    const month = monthRaw.padStart(2, "0");
    const isoValue = `${year}-${month}-${day}`;
    const parsedDayFirst = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (
      !Number.isNaN(parsedDayFirst.getTime()) &&
      parsedDayFirst.getUTCFullYear().toString() === year &&
      (parsedDayFirst.getUTCMonth() + 1).toString().padStart(2, "0") === month &&
      parsedDayFirst.getUTCDate().toString().padStart(2, "0") === day
    ) {
      return isoValue;
    }
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString().slice(0, 10);
};

const deriveAcademicCalendarStatus = (startDate: string, endDate: string) => {
  const today = getCurrentIndiaDate();
  if (endDate && endDate < today) return "Completed";
  if (startDate && startDate > today) return "Upcoming";
  return "Active";
};

const deriveBatchAllocationStatus = (startDate: string, endDate: string, requestedStatus?: string | null) => {
  const normalizedRequested = requestedStatus?.toString().trim().toLowerCase() || "";
  if (normalizedRequested === "released") return "Released";
  const today = getCurrentIndiaDate();
  if (endDate && endDate < today) return "Released";
  if (startDate && startDate > today) return "Planned";
  return "Active";
};

const deriveAcademicRoomAllocationStatus = (startDate: string, endDate: string, requestedStatus?: string | null) => {
  const normalizedRequested = requestedStatus?.toString().trim().toLowerCase() || "";
  if (normalizedRequested === "released" || normalizedRequested === "archived") return "Released";
  const today = getCurrentIndiaDate();
  if (endDate && endDate < today) return "Released";
  if (startDate && startDate > today) return "Planned";
  return "Active";
};

const DEPARTMENT_MAPPING_MODES = new Set(["Exclusive", "Shared", "Priority", "Temporary", "Common School Resource"]);

const normalizeDepartmentMappingFields = (payload: any) => {
  const nextPayload = { ...payload };
  const requestedMode = nextPayload.mapping_mode?.toString().trim() || "Shared";
  if (!DEPARTMENT_MAPPING_MODES.has(requestedMode)) {
    throw new Error("Mapping Mode must be Exclusive, Shared, Priority, Temporary, or Common School Resource.");
  }
  nextPayload.mapping_mode = requestedMode;

  if (requestedMode === "Common School Resource") {
    nextPayload.department_id = null;
  } else if (!Number(nextPayload.department_id || 0)) {
    throw new Error("Select a Department unless Mapping Mode is Common School Resource.");
  }

  if (requestedMode === "Priority") {
    const priorityLevel = Number(nextPayload.priority_level);
    if (!Number.isInteger(priorityLevel) || priorityLevel < 1) {
      throw new Error("Priority Level must be a whole number of 1 or greater for a Priority mapping.");
    }
    nextPayload.priority_level = priorityLevel;
  } else {
    nextPayload.priority_level = null;
  }

  if (requestedMode === "Temporary") {
    const startDate = normalizeIsoDate(nextPayload.start_date);
    const endDate = normalizeIsoDate(nextPayload.end_date);
    if (!startDate || !endDate) {
      throw new Error("Temporary room mappings require both Start Date and End Date.");
    }
    if (startDate > endDate) throw new Error("Temporary mapping End Date cannot be before Start Date.");
    nextPayload.start_date = startDate;
    nextPayload.end_date = endDate;
    nextPayload.status = deriveAcademicRoomAllocationStatus(startDate, endDate, nextPayload.status);
  }

  return nextPayload;
};

const normalizeAcademicRoomAllocationPayload = async (tableName: "department_allocations" | "hod_room_allocations", payload: any) => {
  const nextPayload = { ...payload };
  const isTemporaryDepartmentMapping = tableName === "department_allocations" && nextPayload.mapping_mode === "Temporary";
  const requestedStartDate = normalizeIsoDate(nextPayload.start_date);
  const requestedEndDate = normalizeIsoDate(nextPayload.end_date);
  const calendarId = Number(nextPayload.academic_calendar_id || 0) || null;
  if (!calendarId) {
    if (tableName === "department_allocations" && nextPayload.mapping_mode !== "Common School Resource") {
      throw new Error("A department room mapping must use that department's academic calendar. Select the department calendar before saving.");
    }
    // Legacy mappings have no date range. Keep them usable and do not infer an
    // end date from a similarly named semester, which could release valid data.
    nextPayload.academic_calendar_id = null;
    return tableName === "department_allocations" ? normalizeDepartmentMappingFields(nextPayload) : nextPayload;
  }

  const calendar = await db.prepare(`
    SELECT id, school_id, department_id, semester, start_date, end_date
    FROM academic_calendars WHERE id = ?
  `).get(calendarId) as any;
  if (!calendar) throw new Error("Please select a valid academic calendar.");

  if (nextPayload.school_id && !idsEqual(nextPayload.school_id, calendar.school_id)) {
    throw new Error("The selected academic calendar belongs to a different school.");
  }
  if (tableName === "department_allocations" && nextPayload.department_id && !idsEqual(nextPayload.department_id, calendar.department_id)) {
    throw new Error("The selected academic calendar belongs to a different department.");
  }

  nextPayload.academic_calendar_id = calendar.id;
  nextPayload.school_id = calendar.school_id;
  if (tableName === "department_allocations") nextPayload.department_id = calendar.department_id;
  nextPayload.semester = calendar.semester || nextPayload.semester || null;
  const calendarStartDate = normalizeIsoDate(calendar.start_date);
  const calendarEndDate = normalizeIsoDate(calendar.end_date);
  if (isTemporaryDepartmentMapping) {
    if (!requestedStartDate || !requestedEndDate) {
      throw new Error("Temporary room mappings require both Start Date and End Date.");
    }
    if (requestedStartDate < calendarStartDate || requestedEndDate > calendarEndDate) {
      throw new Error("Temporary mapping dates must fall within the selected academic calendar.");
    }
    nextPayload.start_date = requestedStartDate;
    nextPayload.end_date = requestedEndDate;
  } else {
    nextPayload.start_date = calendarStartDate;
    nextPayload.end_date = calendarEndDate;
  }
  nextPayload.status = deriveAcademicRoomAllocationStatus(nextPayload.start_date, nextPayload.end_date, nextPayload.status);
  return tableName === "department_allocations" ? normalizeDepartmentMappingFields(nextPayload) : nextPayload;
};

const normalizeTimingProfileWorkingDays = (value: any) => {
  const normalized = value?.toString().trim() || "";
  return normalized || "Monday,Tuesday,Wednesday,Thursday,Friday,Saturday";
};

const normalizeTimingProfileSlotPattern = (value: any) => {
  const normalized = value?.toString().trim().replace(/\s+/g, " ") || "";
  return normalized;
};

const parseTimingProfileSlots = (value: any) => {
  const slotText = value?.toString().trim() || "";
  if (!slotText) return [] as Array<{ start_time: string; end_time: string }>;
  const slots = slotText
    .split(/[\n,;]+/)
    .map((part: string) => part.trim())
    .filter(Boolean)
    .map((part: string) => {
      const match = part.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
      if (!match) return null;
      const start = match[1].padStart(5, "0");
      const end = match[2].padStart(5, "0");
      if (start >= end) return null;
      return { start_time: start, end_time: end };
    })
    .filter((slot): slot is { start_time: string; end_time: string } => Boolean(slot))
    .sort((left, right) => left.start_time.localeCompare(right.start_time) || left.end_time.localeCompare(right.end_time));

  return Array.from(
    new Map<string, { start_time: string; end_time: string }>(
      slots.map(slot => [`${slot.start_time}-${slot.end_time}`, slot] as [string, { start_time: string; end_time: string }])
    ).values()
  );
};

const buildTimingProfileSlotWindows = (slots: Array<{ start_time: string; end_time: string }>) => {
  const windows: Array<{ start_time: string; end_time: string; slot_count: number }> = [];
  for (let startIndex = 0; startIndex < slots.length; startIndex += 1) {
    let currentEnd = slots[startIndex].end_time;
    windows.push({
      start_time: slots[startIndex].start_time,
      end_time: currentEnd,
      slot_count: 1,
    });
    for (let endIndex = startIndex + 1; endIndex < slots.length; endIndex += 1) {
      if (slots[endIndex - 1].end_time !== slots[endIndex].start_time) break;
      currentEnd = slots[endIndex].end_time;
      windows.push({
        start_time: slots[startIndex].start_time,
        end_time: currentEnd,
        slot_count: endIndex - startIndex + 1,
      });
    }
  }
  return windows;
};

const normalizeBookingPurposeType = (value: any) => {
  const normalized = value?.toString().trim() || "";
  if (!normalized) return "Non-Academic";
  if (["Academic", "Academic Regular", "Academic-Regular"].includes(normalized)) return "Academic Regular";
  if (["Academic Adjustment", "Academic-Adjustment", "Academic Adjustment / Override"].includes(normalized)) return "Academic Adjustment";
  if (["Non Academic", "Non-Academic", "Event", "Meeting"].includes(normalized)) return "Non-Academic";
  return normalized;
};

const resolveBookingTimingProfile = async (booking: any) => {
  if (!booking?.department_id || !booking?.date) return null;

  const linkedCalendar = await db.prepare(`
    SELECT ac.timing_profile_id
    FROM academic_calendars ac
    WHERE ac.department_id = ?
      AND ac.start_date <= ?
      AND ac.end_date >= ?
      AND LOWER(COALESCE(ac.event_type, '')) != 'examinations'
      AND ac.timing_profile_id IS NOT NULL
    ORDER BY ac.id DESC
    LIMIT 1
  `).get(booking.department_id, booking.date, booking.date) as any;

  const directProfile = linkedCalendar?.timing_profile_id
    ? await db.prepare("SELECT * FROM timing_profiles WHERE id = ?").get(linkedCalendar.timing_profile_id) as any
    : null;
  if (directProfile) return directProfile;

  return await db.prepare(`
    SELECT *
    FROM timing_profiles
    WHERE department_id = ?
    ORDER BY
      CASE WHEN specialization IS NOT NULL AND LOWER(TRIM(specialization)) = LOWER(TRIM(?)) THEN 0 ELSE 1 END,
      id DESC
    LIMIT 1
  `).get(booking.department_id, booking.specialization || "") as any;
};

const getBookingTimingPolicyDetails = async (booking: any) => {
  const purposeType = normalizeBookingPurposeType(booking?.purpose_type);
  const timingProfile = await resolveBookingTimingProfile(booking);
  const slots = parseTimingProfileSlots(timingProfile?.slot_pattern);
  const slotWindows = buildTimingProfileSlotWindows(slots);
  const matchesWindow = slotWindows.some(window => window.start_time === booking?.start_time && window.end_time === booking?.end_time);
  const timingOverride = purposeType !== "Academic Regular" && slots.length > 0 && !matchesWindow ? 1 : 0;
  return { purposeType, timingProfile, slots, slotWindows, matchesWindow, timingOverride };
};

const normalizeTimingProfilePayload = async (
  payload: any,
  referenceCache?: Map<string, any>,
  database: DatabaseClient = db,
) => {
  const nextPayload = { ...payload };
  const departmentId = nextPayload.department_id ? Number(nextPayload.department_id) : null;
  const schoolId = nextPayload.school_id ? Number(nextPayload.school_id) : null;

  const departmentCacheKey = departmentId ? `department:${departmentId}` : "";
  let department = departmentCacheKey ? referenceCache?.get(departmentCacheKey) : null;
  if (department === undefined || (!department && departmentId)) {
    department = departmentId
      ? await database.prepare("SELECT id, school_id FROM departments WHERE id = ?").get(departmentId) as any
      : null;
    if (departmentCacheKey) referenceCache?.set(departmentCacheKey, department);
  }

  if (departmentId && !department) {
    throw new Error("Please select a valid department.");
  }

  if (schoolId) {
    const schoolCacheKey = `school:${schoolId}`;
    let school = referenceCache?.get(schoolCacheKey);
    if (school === undefined) {
      school = await database.prepare("SELECT id FROM schools WHERE id = ?").get(schoolId) as any;
      referenceCache?.set(schoolCacheKey, school);
    }
    if (!school) {
      throw new Error("Please select a valid school.");
    }
  }

  if (department && schoolId && department.school_id?.toString() !== schoolId.toString()) {
    throw new Error("Selected department does not belong to the selected school.");
  }

  nextPayload.department_id = department?.id || null;
  nextPayload.school_id = department?.school_id || schoolId || null;
  nextPayload.profile_id = nextPayload.profile_id?.toString().trim() || null;
  nextPayload.profile_name = nextPayload.profile_name?.toString().trim() || nextPayload.profile_id || null;
  nextPayload.program = nextPayload.program?.toString().trim() || null;
  nextPayload.specialization = nextPayload.specialization?.toString().trim() || null;
  nextPayload.academic_year = nextPayload.academic_year?.toString().trim() || null;
  nextPayload.year_of_study = nextPayload.year_of_study?.toString().trim() || null;
  nextPayload.semester = nextPayload.semester?.toString().trim() || null;
  nextPayload.section = nextPayload.section?.toString().trim() || null;
  nextPayload.working_days = normalizeTimingProfileWorkingDays(nextPayload.working_days);
  nextPayload.slot_pattern = normalizeTimingProfileSlotPattern(nextPayload.slot_pattern);
  nextPayload.notes = nextPayload.notes?.toString().trim() || null;

  if (!nextPayload.profile_id) {
    throw new Error("Timing Profile ID is required.");
  }
  if (!nextPayload.profile_name) {
    throw new Error("Timing Profile Name is required.");
  }
  if (!nextPayload.slot_pattern) {
    throw new Error("Slot Timings are required.");
  }

  return nextPayload;
};

const normalizeAcademicCalendarPayload = async (payload: any) => {
  const nextPayload = { ...payload };
  const departmentId = nextPayload.department_id ? Number(nextPayload.department_id) : null;
  const department = departmentId
    ? await db.prepare("SELECT id, school_id FROM departments WHERE id = ?").get(departmentId) as any
    : null;

  if (!department) {
    throw new Error("Please select a valid department.");
  }

  const startDate = normalizeIsoDate(nextPayload.start_date);
  const endDate = normalizeIsoDate(nextPayload.end_date);
  if (!startDate || !endDate) {
    throw new Error("Start date and end date are required.");
  }
  if (startDate > endDate) {
    throw new Error("Academic calendar start date cannot be after the end date.");
  }

  const timingProfileId = nextPayload.timing_profile_id ? Number(nextPayload.timing_profile_id) : null;
  const timingProfile = timingProfileId
    ? await db.prepare("SELECT id, school_id, department_id, specialization FROM timing_profiles WHERE id = ?").get(timingProfileId) as any
    : null;
  if (timingProfileId && !timingProfile) {
    throw new Error("Please select a valid timing profile.");
  }
  if (timingProfile?.department_id && timingProfile.department_id.toString() !== department.id.toString()) {
    throw new Error("Selected timing profile does not belong to the selected department.");
  }
  if (timingProfile?.school_id && timingProfile.school_id.toString() !== department.school_id.toString()) {
    throw new Error("Selected timing profile does not belong to the selected school.");
  }
  if (
    timingProfile?.specialization &&
    nextPayload.specialization &&
    normalizeAcademicContextText(timingProfile.specialization) !== normalizeAcademicContextText(nextPayload.specialization)
  ) {
    throw new Error("Selected timing profile does not belong to the selected specialization / branch.");
  }

  nextPayload.department_id = department.id;
  nextPayload.school_id = department.school_id;
  nextPayload.program = nextPayload.program?.toString().trim() || null;
  nextPayload.batch = nextPayload.batch?.toString().trim() || null;
  nextPayload.specialization = nextPayload.specialization?.toString().trim() || timingProfile?.specialization || null;
  nextPayload.academic_year = nextPayload.academic_year?.toString().trim() || null;
  nextPayload.year_of_study = nextPayload.year_of_study?.toString().trim() || null;
  nextPayload.semester = nextPayload.semester?.toString().trim() || null;
  nextPayload.timing_profile_id = timingProfile?.id || null;
  nextPayload.event_type = nextPayload.event_type?.toString().trim() || "Semester Period";
  nextPayload.title = nextPayload.title?.toString().trim() || `${nextPayload.program || "Academic"} ${nextPayload.semester || "Period"}`;
  nextPayload.start_date = startDate;
  nextPayload.end_date = endDate;
  nextPayload.status = deriveAcademicCalendarStatus(startDate, endDate);
  nextPayload.notes = nextPayload.notes?.toString().trim() || null;
  return nextPayload;
};

const normalizeBatchRoomAllocationPayload = async (payload: any) => {
  const nextPayload = { ...payload };
  const buildSplitAllocationGroupId = (value: any) => {
    const slugify = (input: unknown) => input?.toString().trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "";
    const parts = [
      slugify(value?.department_id),
      slugify(value?.program),
      slugify(value?.batch),
      slugify(value?.specialization),
      slugify(value?.year_of_study),
      slugify(value?.semester),
      slugify(value?.start_date),
      slugify(value?.end_date),
    ].filter(Boolean);
    return parts.length ? `SPLIT-${parts.join("-")}` : null;
  };
  const calendarId = nextPayload.academic_calendar_id ? Number(nextPayload.academic_calendar_id) : null;
  const linkedCalendar = calendarId
    ? await db.prepare(`
      SELECT id, school_id, department_id, program, batch, specialization, academic_year, year_of_study, semester, start_date, end_date
      FROM academic_calendars
      WHERE id = ?
    `).get(calendarId) as any
    : null;

  if (calendarId && !linkedCalendar) {
    throw new Error("Please select a valid academic calendar.");
  }

  const departmentId = Number(nextPayload.department_id || linkedCalendar?.department_id || 0) || null;
  const department = departmentId
    ? await db.prepare("SELECT id, school_id FROM departments WHERE id = ?").get(departmentId) as any
    : null;
  if (!department) {
    throw new Error("Please select a valid department.");
  }

  const roomId = nextPayload.room_id ? Number(nextPayload.room_id) : null;
  const room = roomId
    ? await db.prepare("SELECT id, room_number, room_type, capacity FROM rooms WHERE id = ?").get(roomId) as any
    : null;
  if (!room) {
    throw new Error("Please select a valid room.");
  }

  const startDate = normalizeIsoDate(nextPayload.start_date || linkedCalendar?.start_date);
  const endDate = normalizeIsoDate(nextPayload.end_date || linkedCalendar?.end_date);
  if (!startDate || !endDate) {
    throw new Error("Allocation start date and end date are required.");
  }
  if (startDate > endDate) {
    throw new Error("Allocation start date cannot be after the end date.");
  }

  nextPayload.academic_calendar_id = linkedCalendar?.id || null;
  nextPayload.department_id = department.id;
  nextPayload.school_id = department.school_id;
  nextPayload.room_id = room.id;
  nextPayload.program = nextPayload.program?.toString().trim() || linkedCalendar?.program || null;
  nextPayload.batch = nextPayload.batch?.toString().trim() || linkedCalendar?.batch || null;
  nextPayload.specialization = nextPayload.specialization?.toString().trim() || linkedCalendar?.specialization || null;
  nextPayload.academic_year = nextPayload.academic_year?.toString().trim() || linkedCalendar?.academic_year || null;
  nextPayload.year_of_study = nextPayload.year_of_study?.toString().trim() || linkedCalendar?.year_of_study || null;
  nextPayload.semester = nextPayload.semester?.toString().trim() || linkedCalendar?.semester || null;
  nextPayload.start_date = startDate;
  nextPayload.end_date = endDate;
  nextPayload.allocation_mode = ["exclusive", "shared"].includes((nextPayload.allocation_mode || "").toString().trim().toLowerCase())
    ? ((nextPayload.allocation_mode || "").toString().trim().toLowerCase() === "exclusive" ? "Exclusive" : "Shared")
    : "Shared";
  nextPayload.allocation_pattern = ["split room", "split"].includes((nextPayload.allocation_pattern || "").toString().trim().toLowerCase())
    ? "Split Room"
    : "Single Room";
  nextPayload.split_group_id = nextPayload.allocation_pattern === "Split Room"
    ? (nextPayload.split_group_id?.toString().trim() || buildSplitAllocationGroupId(nextPayload))
    : null;
  nextPayload.room_type = room.room_type;
  nextPayload.capacity = parseInt(nextPayload.capacity, 10) || 0;
  nextPayload.status = deriveBatchAllocationStatus(startDate, endDate, nextPayload.status);
  nextPayload.notes = nextPayload.notes?.toString().trim() || null;

  if (nextPayload.capacity <= 0) {
    throw new Error("Required capacity must be greater than zero.");
  }
  if (nextPayload.capacity > room.capacity) {
    throw new Error(`Room ${room.room_number} capacity is ${room.capacity}, but required capacity is ${nextPayload.capacity}.`);
  }
  if (nextPayload.allocation_pattern === "Split Room" && !nextPayload.split_group_id) {
    throw new Error("Split Room allocations need a split allocation group.");
  }
  const departmentAllocationError = await getDepartmentAllocationLinkError(nextPayload.room_id, nextPayload.department_id, nextPayload.semester, undefined, nextPayload.academic_calendar_id);
  if (departmentAllocationError) {
    throw new Error(departmentAllocationError);
  }

  const sourceMapping = await getDepartmentAllocationLink(
    nextPayload.room_id,
    nextPayload.department_id,
    nextPayload.semester,
    undefined,
    nextPayload.academic_calendar_id,
  );
  const sourceMappingMode = sourceMapping?.mapping_mode?.toString().trim() || "Shared";
  nextPayload.source_mapping_mode = sourceMappingMode;
  nextPayload.mapping_priority = sourceMappingMode === "Priority"
    ? (Number(sourceMapping?.priority_level) || null)
    : null;
  // A batch must not weaken an Exclusive Department Room Mapping.
  if (sourceMappingMode === "Exclusive") nextPayload.allocation_mode = "Exclusive";

  return nextPayload;
};

const getBatchAllocationOverlapError = async (allocation: any, excludeId?: string | number, existingRows?: any[]) => {
  if (!allocation?.room_id || !allocation?.start_date || !allocation?.end_date) return null;
  const room = await db.prepare("SELECT room_number FROM rooms WHERE id = ?").get(allocation.room_id) as any;
  const existingAllocations = Array.isArray(existingRows)
    ? existingRows.filter(existing => idsEqual(existing?.room_id, allocation.room_id) && (!excludeId || !idsEqual(existing?.id, excludeId)))
    : await db.prepare(`
      SELECT id, department_id, program, batch, academic_year, year_of_study, semester, start_date, end_date, status, allocation_mode, source_mapping_mode, mapping_priority
      FROM batch_room_allocations
      WHERE room_id = ?
      ${excludeId ? "AND id != ?" : ""}
    `).all(allocation.room_id, ...(excludeId ? [excludeId] : [])) as any[];

  const conflictingAllocation = existingAllocations.find(existing => {
    if ((existing.status || "").toString().trim().toLowerCase() === "released") return false;
    const existingStart = normalizeIsoDate(existing.start_date);
    const existingEnd = normalizeIsoDate(existing.end_date);
    const overlaps = !(existingEnd < allocation.start_date || existingStart > allocation.end_date);
    if (!overlaps) return false;
    const existingMode = (existing.allocation_mode || "Shared").toString().trim().toLowerCase();
    const nextMode = (allocation.allocation_mode || "Shared").toString().trim().toLowerCase();
    if (existingMode !== "shared" || nextMode !== "shared") return true;

    const existingPriority = (existing.source_mapping_mode || "").toString().trim() === "Priority"
      ? (Number(existing.mapping_priority) || Number.MAX_SAFE_INTEGER)
      : Number.MAX_SAFE_INTEGER;
    const nextPriority = (allocation.source_mapping_mode || "").toString().trim() === "Priority"
      ? (Number(allocation.mapping_priority) || Number.MAX_SAFE_INTEGER)
      : Number.MAX_SAFE_INTEGER;
    // Lower Priority Level wins. Non-priority shared mappings rank after a
    // Priority mapping, while ordinary Shared mappings may still overlap.
    return existingPriority <= nextPriority && (existingPriority !== Number.MAX_SAFE_INTEGER || nextPriority !== Number.MAX_SAFE_INTEGER);
  });

  if (!conflictingAllocation) return null;
  return `Room ${room?.room_number || allocation.room_id} already has an overlapping Exclusive or higher-priority batch allocation for the selected dates.`;
};

const syncBatchAllocationStatuses = async () => {
  const allocations = await db.prepare("SELECT id, start_date, end_date, status FROM batch_room_allocations").all() as any[];
  for (const allocation of allocations) {
    const nextStatus = deriveBatchAllocationStatus(normalizeIsoDate(allocation.start_date), normalizeIsoDate(allocation.end_date), allocation.status);
    if (nextStatus !== allocation.status) {
      await db.prepare("UPDATE batch_room_allocations SET status = ? WHERE id = ?").run(nextStatus, allocation.id);
    }
  }
};

const syncAcademicAllocationLifecycles = async () => {
  const calendars = await db.prepare("SELECT id, start_date, end_date, status FROM academic_calendars").all() as any[];
  for (const calendar of calendars) {
    const nextStatus = deriveAcademicCalendarStatus(normalizeIsoDate(calendar.start_date), normalizeIsoDate(calendar.end_date));
    if (nextStatus !== calendar.status) {
      await db.prepare("UPDATE academic_calendars SET status = ? WHERE id = ?").run(nextStatus, calendar.id);
    }
  }

  for (const tableName of ["hod_room_allocations", "department_allocations"] as const) {
    const allocations = await db.prepare(`
      SELECT id, start_date, end_date, status
      FROM ${tableName}
      WHERE academic_calendar_id IS NOT NULL
    `).all() as any[];
    for (const allocation of allocations) {
      const nextStatus = deriveAcademicRoomAllocationStatus(
        normalizeIsoDate(allocation.start_date),
        normalizeIsoDate(allocation.end_date),
        allocation.status,
      );
      if (nextStatus !== allocation.status) {
        await db.prepare(`UPDATE ${tableName} SET status = ? WHERE id = ?`).run(nextStatus, allocation.id);
      }
    }
  }
};

// --- SERVER-SIDE TABLE CACHE ---
// Caches SELECT * results for lookup tables that change rarely.
// TTL: 30 s. Busted on every write (POST / PUT / DELETE / import-bulk).
const SERVER_CACHE_TTL_MS = 30_000;
const serverTableCache = new Map<string, { data: any; expiresAt: number }>();
const CACHEABLE_SERVER_TABLES = new Set([
  "rooms", "schools", "departments", "buildings", "blocks", "floors",
  "timing_profiles", "academic_calendars", "equipment",
  "department_allocations", "hod_room_allocations", "batch_room_allocations", "campuses", "schedules",
]);
const getFromServerCache = (key: string): any | null => {
  const entry = serverTableCache.get(key);
  if (entry && entry.expiresAt > Date.now()) return entry.data;
  serverTableCache.delete(key);
  return null;
};
const setInServerCache = (key: string, data: any) =>
  serverTableCache.set(key, { data, expiresAt: Date.now() + SERVER_CACHE_TTL_MS });
const bustServerCache = (...tableNames: string[]) =>
  tableNames.forEach(n => serverTableCache.delete(n));

// Throttled sync: reads can trigger status auto-update at most once per 60 s.
let lastBatchSyncAt = 0;
const maybeSyncBatchAllocationStatuses = async () => {
  if (Date.now() - lastBatchSyncAt < 60_000) return;
  lastBatchSyncAt = Date.now();
  bustServerCache("academic_calendars", "hod_room_allocations", "department_allocations", "batch_room_allocations");
  await Promise.all([syncAcademicAllocationLifecycles(), syncBatchAllocationStatuses()]);
};

const getDayOfWeekForDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { weekday: "long" });

const parseSemesterNumber = (value: any) => {
  const normalized = normalizeDuplicateValue(value)?.toString() || "";
  if (!normalized) return null;

  const numericMatch = normalized.match(/(?:semester|sem)?\s*(\d+)/)?.[1];
  if (numericMatch) return Number(numericMatch);

  const romanMatch = normalized.match(/\b(i|ii|iii|iv|v|vi|vii|viii|ix|x)\b/);
  if (!romanMatch) return null;

  const romanToNumber: Record<string, number> = {
    i: 1,
    ii: 2,
    iii: 3,
    iv: 4,
    v: 5,
    vi: 6,
    vii: 7,
    viii: 8,
    ix: 9,
    x: 10,
  };
  return romanToNumber[romanMatch[1]] || null;
};

const normalizeSemesterKey = (value: any) => {
  const normalized = normalizeDuplicateValue(value)?.toString() || "";
  if (!normalized) return "";
  if (normalized.includes("odd") || normalized.includes("fall")) return "odd";
  if (normalized.includes("even") || normalized.includes("spring") || normalized.includes("summer")) return "even";
  const semesterNumber = parseSemesterNumber(value);
  if (semesterNumber) return semesterNumber % 2 === 0 ? "even" : "odd";
  return normalized;
};

const isExaminationCalendarEvent = (calendar: any) => {
  const eventType = normalizeDuplicateValue(calendar?.event_type)?.toString() || "";
  const title = normalizeDuplicateValue(calendar?.title)?.toString() || "";
  return eventType.includes("exam") || eventType.includes("ciat") || title.includes("exam") || title.includes("ciat");
};

const normalizeAcademicContextText = (value: any) =>
  normalizeDuplicateValue(value)?.toString() || "";

const getDepartmentAllocationLink = async (roomId: any, departmentId: any, semester?: any, context?: BulkImportContext, academicCalendarId?: any) => {
  const numericRoomId = Number(roomId || 0) || null;
  const numericDepartmentId = Number(departmentId || 0) || null;
  if (!numericRoomId || !numericDepartmentId) return null;
  const department = await db.prepare("SELECT school_id FROM departments WHERE id = ?").get(numericDepartmentId) as any;
  if (!department?.school_id) return null;
  const normalizedSemester = normalizeSemesterKey(semester);
  const normalizedCalendarId = Number(academicCalendarId || 0) || "";
  const cacheKey = [numericRoomId, numericDepartmentId, normalizedSemester || "", normalizedCalendarId].join("|");
  if (context?.departmentAllocationLinksByContext.has(cacheKey)) {
    return context.departmentAllocationLinksByContext.get(cacheKey) || null;
  }

  const matches = await db.prepare(`
    SELECT id, room_id, department_id, school_id, semester, academic_calendar_id, status, mapping_mode, priority_level
    FROM department_allocations
    WHERE room_id = ?
      AND COALESCE(status, 'Active') NOT IN ('Released', 'Completed')
      AND (
        department_id = ?
        OR (department_id IS NULL AND school_id = ? AND COALESCE(mapping_mode, 'Shared') = 'Common School Resource')
      )
    ORDER BY id DESC
  `).all(numericRoomId, numericDepartmentId, department.school_id) as any[];

  if (matches.length === 0) return null;
  const semesterMatches = !normalizedSemester
    ? matches
    : matches.filter(match => normalizeSemesterKey(match.semester) === normalizedSemester);
  const matchedAllocation = normalizedCalendarId
    ? semesterMatches.find(match => idsEqual(match.academic_calendar_id, normalizedCalendarId))
      // Preserve records created before calendars were linked; new linked records
      // always use the precise calendar match above.
      || semesterMatches.find(match => !match.academic_calendar_id)
      || null
    : semesterMatches[0] || null;
  context?.departmentAllocationLinksByContext.set(cacheKey, matchedAllocation || null);
  return matchedAllocation;
};

const getDepartmentAllocationLinkError = async (roomId: any, departmentId: any, semester?: any, context?: BulkImportContext, academicCalendarId?: any) => {
  if (!roomId || !departmentId) return "Please select both department and room.";
  const linkedAllocation = await getDepartmentAllocationLink(roomId, departmentId, semester, context, academicCalendarId);
  if (linkedAllocation) return null;

  const roomCacheKey = roomId.toString();
  let roomNumber = context?.roomNumberById.get(roomCacheKey) || "";
  if (!roomNumber) {
    const room = await db.prepare("SELECT room_number FROM rooms WHERE id = ?").get(roomId) as any;
    roomNumber = room?.room_number || "";
    context?.roomNumberById.set(roomCacheKey, roomNumber);
  }

  const departmentCacheKey = departmentId.toString();
  let departmentName = context?.departmentNameById.get(departmentCacheKey) || "";
  if (!departmentName) {
    const department = await db.prepare("SELECT name FROM departments WHERE id = ?").get(departmentId) as any;
    departmentName = department?.name || "";
    context?.departmentNameById.set(departmentCacheKey, departmentName);
  }
  const semesterLabel = normalizeSemesterKey(semester) ? ` for ${semester}` : "";
  return `Room ${roomNumber || roomId} is not mapped to ${departmentName || "the selected department"}${semesterLabel} in Department Allocation. Create the department allocation first.`;
};

const getHodRoomAllocationLink = async (roomId: any, hodUserId: any, semester?: any, academicCalendarId?: any) => {
  const numericRoomId = Number(roomId || 0) || null;
  const numericHodUserId = Number(hodUserId || 0) || null;
  if (!numericRoomId || !numericHodUserId) return null;

  const matches = await db.prepare(`
    SELECT id, semester, academic_calendar_id, status
    FROM hod_room_allocations
    WHERE room_id = ? AND hod_user_id = ? AND COALESCE(status, 'Active') NOT IN ('Released', 'Completed')
    ORDER BY id DESC
  `).all(numericRoomId, numericHodUserId) as any[];

  const normalizedSemester = normalizeSemesterKey(semester);
  const semesterMatches = !normalizedSemester ? matches : matches.filter((match: any) => normalizeSemesterKey(match?.semester) === normalizedSemester);
  const normalizedCalendarId = Number(academicCalendarId || 0) || null;
  if (!normalizedCalendarId) return semesterMatches[0] || null;
  return semesterMatches.find((match: any) => idsEqual(match.academic_calendar_id, normalizedCalendarId))
    || semesterMatches.find((match: any) => !match.academic_calendar_id)
    || null;
};

const getHodRoomAllocationLinkError = async (roomId: any, hodUserId: any, semester?: any, academicCalendarId?: any) => {
  if (!roomId || !hodUserId) return "Please select both HOD and room.";
  const linkedAllocation = await getHodRoomAllocationLink(roomId, hodUserId, semester, academicCalendarId);
  if (linkedAllocation) return null;

  const room = await db.prepare("SELECT room_number FROM rooms WHERE id = ?").get(roomId) as any;
  const hodUser = await db.prepare("SELECT full_name, employee_id FROM users WHERE id = ?").get(hodUserId) as any;
  const hodLabel = hodUser?.full_name || hodUser?.employee_id || "the selected HOD";
  const semesterLabel = normalizeSemesterKey(semester) ? ` for ${semester}` : "";
  return `Room ${room?.room_number || roomId} is not allocated to ${hodLabel}${semesterLabel} in HOD Room Allocation. Allocate the room to this HOD first.`;
};

// Department mappings must draw from the room pool allocated to the selected
// school for that semester. This protects imports and administrator actions,
// which do not have an individual HOD identity to validate against.
const getSchoolHodRoomPoolError = async (roomId: any, schoolId: any, semester?: any) => {
  const numericRoomId = Number(roomId || 0) || null;
  const numericSchoolId = Number(schoolId || 0) || null;
  if (!numericRoomId || !numericSchoolId) return "Please select both school and room.";

  const matches = await db.prepare(`
    SELECT id, semester
    FROM hod_room_allocations
    WHERE room_id = ? AND school_id = ? AND COALESCE(status, 'Active') NOT IN ('Released', 'Completed')
    ORDER BY id DESC
  `).all(numericRoomId, numericSchoolId) as any[];
  const normalizedSemester = normalizeSemesterKey(semester);
  const isAllocated = !normalizedSemester
    ? matches.length > 0
    : matches.some(match => normalizeSemesterKey(match?.semester) === normalizedSemester);
  if (isAllocated) return null;

  const [room, school] = await Promise.all([
    db.prepare("SELECT room_number FROM rooms WHERE id = ?").get(numericRoomId) as Promise<any>,
    db.prepare("SELECT name FROM schools WHERE id = ?").get(numericSchoolId) as Promise<any>,
  ]);
  const semesterLabel = normalizedSemester ? ` for ${semester}` : "";
  return `Room ${room?.room_number || roomId} is not available in the HOD Room Allocation pool for ${school?.name || "the selected school"}${semesterLabel}. Allocate it to that school's HOD pool first.`;
};

const countDependentBatchRoomAllocations = async (roomId: any, departmentId: any, semester?: any) => {
  const numericRoomId = Number(roomId || 0) || null;
  const numericDepartmentId = Number(departmentId || 0) || null;
  if (!numericRoomId || !numericDepartmentId) return 0;

  const matches = await db.prepare(`
    SELECT id, semester
    FROM batch_room_allocations
    WHERE room_id = ? AND department_id = ?
  `).all(numericRoomId, numericDepartmentId) as any[];

  const normalizedSemester = normalizeSemesterKey(semester);
  if (!normalizedSemester) return matches.length;

  return matches.filter(match => normalizeSemesterKey(match?.semester) === normalizedSemester).length;
};

const countDependentDepartmentRoomMappingsForHodAllocation = async (roomId: any, hodUserId: any, semester?: any) => {
  const numericRoomId = Number(roomId || 0) || null;
  const numericHodUserId = Number(hodUserId || 0) || null;
  if (!numericRoomId || !numericHodUserId) return 0;

  const assignments = await db.prepare(`
    SELECT department_id
    FROM user_department_assignments
    WHERE user_id = ?
  `).all(numericHodUserId) as any[];
  const departmentIds = assignments
    .map((assignment: any) => assignment?.department_id?.toString?.())
    .filter(Boolean);
  if (departmentIds.length === 0) return 0;

  const placeholders = departmentIds.map(() => "?").join(", ");
  const matches = await db.prepare(`
    SELECT id, semester
    FROM department_allocations
    WHERE room_id = ?
      AND department_id IN (${placeholders})
  `).all(numericRoomId, ...departmentIds) as any[];

  const normalizedSemester = normalizeSemesterKey(semester);
  if (!normalizedSemester) return matches.length;
  return matches.filter((match: any) => normalizeSemesterKey(match?.semester) === normalizedSemester).length;
};

const normalizeScheduleSpecializationValue = (value: any) => {
  const raw = value?.toString().trim();
  if (!raw) return null;
  const normalized = raw.replace(/\s+/g, " ").trim();
  if (!normalized) return null;
  return normalized.toUpperCase();
};

const normalizeScheduleProgramValue = (value: any) => {
  const raw = value?.toString().trim();
  if (!raw) return null;
  const normalized = raw.replace(/\s+/g, " ").trim();
  if (!normalized) return null;

  const aliases: Record<string, string> = {
    "bsc": "B.Sc",
    "b.sc": "B.Sc",
    "b.sc.": "B.Sc",
    "bsc hon's": "B.Sc (Hon's)",
    "b.sc hon's": "B.Sc (Hon's)",
    "b.sc. hon's": "B.Sc (Hon's)",
    "bsc hons": "B.Sc (Hon's)",
    "b.sc hons": "B.Sc (Hon's)",
    "b.sc. hons": "B.Sc (Hon's)",
    "bsc honours": "B.Sc (Hon's)",
    "b.sc honours": "B.Sc (Hon's)",
    "b.sc. honours": "B.Sc (Hon's)",
    "bsc honors": "B.Sc (Hon's)",
    "b.sc honors": "B.Sc (Hon's)",
    "b.sc. honors": "B.Sc (Hon's)",
    "bsc (hon's)": "B.Sc (Hon's)",
    "b.sc (hon's)": "B.Sc (Hon's)",
    "b.sc. (hon's)": "B.Sc (Hon's)",
    "bsc (hons)": "B.Sc (Hon's)",
    "b.sc (hons)": "B.Sc (Hon's)",
    "b.sc. (hons)": "B.Sc (Hon's)",
    "bpt": "BPT",
    "b pt": "BPT",
    "btech": "B.Tech",
    "b tech": "B.Tech",
    "b.tech": "B.Tech",
    "mtech": "M.Tech",
    "m tech": "M.Tech",
    "m.tech": "M.Tech",
    "bpharm": "B.Pharm",
    "b pharm": "B.Pharm",
    "b.pharm": "B.Pharm",
  };

  return aliases[normalized.toLowerCase()] || normalized;
};

const normalizeSchedulePayload = (payload: any) => ({
  ...payload,
  program: normalizeScheduleProgramValue(payload?.program),
  specialization: normalizeScheduleSpecializationValue(payload?.specialization || payload?.branch),
  section: payload?.section?.toString().trim() || null,
  faculty_code: payload?.faculty_code?.toString().trim() || null,
  faculty_display_name: payload?.faculty_display_name?.toString().trim() || null,
  faculty_full_name: payload?.faculty_full_name?.toString().trim() || null,
  faculty: (
    payload?.faculty?.toString().trim() ||
    payload?.faculty_display_name?.toString().trim() ||
    payload?.faculty_full_name?.toString().trim() ||
    payload?.faculty_code?.toString().trim() ||
    null
  ),
  session_group_id: payload?.session_group_id?.toString().trim() || null,
});

const buildDepartmentScheduleCodeSegment = (department: any) => {
  const raw = department?.department_id?.toString().trim() || department?.name?.toString().trim() || "GEN";
  const compact = raw.replace(/[^a-z0-9]+/gi, " ").trim();
  if (!compact) return "GEN";
  if (department?.department_id) {
    return compact.replace(/\s+/g, "-").toUpperCase();
  }
  const acronym = compact
    .split(/\s+/)
    .filter(Boolean)
    .map((part: string) => part[0])
    .join("")
    .toUpperCase();
  return acronym || compact.replace(/\s+/g, "-").toUpperCase();
};

const buildScheduleProgramCodeSegment = (program: any) => {
  const normalizedProgram = normalizeScheduleProgramValue(program);
  if (!normalizedProgram) return "";
  return normalizedProgram.replace(/[^a-z0-9]+/gi, "").toUpperCase();
};

const buildScheduleCodePrefix = (department: any, program: any, specialization: any) => {
  const departmentSegment = buildDepartmentScheduleCodeSegment(department);
  const programSegment = buildScheduleProgramCodeSegment(program);
  const specializationSegment = normalizeScheduleSpecializationValue(specialization);
  return ["SCH", departmentSegment, programSegment, specializationSegment].filter(Boolean).join("-");
};

type BulkImportContext = {
  tableName: string;
  records: any[];
  referenceByKey: Map<string, any>;
  departmentById: Map<string, any>;
  roomById: Map<string, any>;
  roomBookableErrorByRoomId: Map<string, string | null>;
  departmentAllocationLinksByContext: Map<string, any>;
  roomNumberById: Map<string, string>;
  departmentNameById: Map<string, string>;
  scheduleCodeSequenceByPrefix: Map<string, number>;
};

const createBulkImportContext = (tableName: string, records: any[]): BulkImportContext => ({
  tableName,
  records,
  referenceByKey: new Map(),
  departmentById: new Map(),
  roomById: new Map(),
  roomBookableErrorByRoomId: new Map(),
  departmentAllocationLinksByContext: new Map(),
  roomNumberById: new Map(),
  departmentNameById: new Map(),
  scheduleCodeSequenceByPrefix: new Map(),
});

const getCachedDepartmentForScheduleCode = async (departmentId: any, context?: BulkImportContext) => {
  if (!departmentId) return null;
  const cacheKey = departmentId.toString();
  if (context?.departmentById.has(cacheKey)) {
    return context.departmentById.get(cacheKey) || null;
  }

  const department = await db.prepare("SELECT id, department_id, name FROM departments WHERE id = ?").get(departmentId) as any;
  context?.departmentById.set(cacheKey, department || null);
  return department || null;
};

const seedScheduleCodeSequenceCache = async (context: BulkImportContext) => {
  if (context.scheduleCodeSequenceByPrefix.size > 0) return;
  const rows = context.records.length > 0
    ? context.records
    : await db.prepare("SELECT id, schedule_code FROM schedules WHERE schedule_code IS NOT NULL").all() as any[];
  rows.forEach((row: any) => {
    const code = row?.schedule_code?.toString().trim() || "";
    const match = code.match(/^(.*)-(\d{3,})$/);
    if (!match) return;
    const prefix = match[1];
    const sequence = parseInt(match[2], 10);
    if (!Number.isFinite(sequence)) return;
    const current = context.scheduleCodeSequenceByPrefix.get(prefix) || 0;
    if (sequence > current) {
      context.scheduleCodeSequenceByPrefix.set(prefix, sequence);
    }
  });
};

const assignScheduleCode = async (payload: any, existingId?: any, existingItem?: any, context?: BulkImportContext) => {
  const mergedPayload = { ...(existingItem || {}), ...(payload || {}) };
  const department = mergedPayload?.department_id
    ? await getCachedDepartmentForScheduleCode(mergedPayload.department_id, context)
    : null;
  const prefix = buildScheduleCodePrefix(department, mergedPayload.program, mergedPayload.specialization);
  const existingCode = existingItem?.schedule_code?.toString().trim() || "";
  if (existingCode && existingCode.startsWith(`${prefix}-`)) {
    return existingCode;
  }

  if (context?.tableName === "schedules") {
    await seedScheduleCodeSequenceCache(context);
    const nextSequence = (context.scheduleCodeSequenceByPrefix.get(prefix) || 0) + 1;
    context.scheduleCodeSequenceByPrefix.set(prefix, nextSequence);
    return `${prefix}-${String(nextSequence).padStart(3, "0")}`;
  }

  const rows = await db.prepare("SELECT id, schedule_code FROM schedules WHERE schedule_code IS NOT NULL").all() as any[];
  let maxSequence = 0;
  rows.forEach((row: any) => {
    if (existingId && idsEqual(row?.id, existingId)) return;
    const code = row?.schedule_code?.toString().trim() || "";
    if (!code.startsWith(`${prefix}-`)) return;
    const sequence = parseInt(code.slice(prefix.length + 1), 10);
    if (Number.isFinite(sequence)) {
      maxSequence = Math.max(maxSequence, sequence);
    }
  });
  return `${prefix}-${String(maxSequence + 1).padStart(3, "0")}`;
};

const backfillMissingScheduleCodes = async (rows: any[]) => {
  const rowArray = Array.isArray(rows) ? rows : [];
  // Fast path: skip all DB work when every row already has a schedule_code
  const rowsNeedingBackfill = rowArray.filter(row => row?.id && !row?.schedule_code?.toString().trim());
  if (rowsNeedingBackfill.length === 0) return rows;
  for (const row of rowsNeedingBackfill) {
    const scheduleCode = await assignScheduleCode(row, row.id, row);
    if (row.schedule_code !== scheduleCode) {
      await db.prepare("UPDATE schedules SET schedule_code = ? WHERE id = ?").run(scheduleCode, row.id);
      row.schedule_code = scheduleCode;
    }
  }
  return rows;
};

const normalizeYearOfStudyKey = (value: any) => {
  const normalized = value?.toString().trim().toLowerCase() || "";
  if (!normalized) return "";
  const numericMatch =
    normalized.match(/(?:^|\b)(\d+)(?:st|nd|rd|th)?\s*year\b/)?.[1] ||
    normalized.match(/\byear\s*(\d+)\b/)?.[1] ||
    normalized.match(/^(\d+)$/)?.[1];
  if (numericMatch) return numericMatch;

  const romanMatch =
    normalized.match(/\b(i|ii|iii|iv|v|vi|vii|viii|ix|x)\s*year\b/)?.[1] ||
    normalized.match(/\byear\s*(i|ii|iii|iv|v|vi|vii|viii|ix|x)\b/)?.[1] ||
    normalized.match(/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/)?.[1];
  if (!romanMatch) return "";

  const romanToNumber: Record<string, string> = {
    i: "1",
    ii: "2",
    iii: "3",
    iv: "4",
    v: "5",
    vi: "6",
    vii: "7",
    viii: "8",
    ix: "9",
    x: "10",
  };
  return romanToNumber[romanMatch] || "";
};

const allocationMatchesCalendarContext = (allocation: any, calendar: any) => {
  if (calendar?.id && allocation?.academic_calendar_id && allocation.academic_calendar_id.toString() === calendar.id.toString()) return true;
  if (!allocation?.department_id || !calendar?.department_id) return false;
  if (allocation.department_id.toString() !== calendar.department_id.toString()) return false;

  const allocationSemester = normalizeSemesterKey(allocation.semester);
  const calendarSemester = normalizeSemesterKey(calendar.semester);
  if (allocationSemester && calendarSemester && allocationSemester !== calendarSemester) return false;

  if (calendar?.program && normalizeAcademicContextText(allocation.program) !== normalizeAcademicContextText(calendar.program)) return false;
  if (calendar?.batch && normalizeAcademicContextText(allocation.batch) !== normalizeAcademicContextText(calendar.batch)) return false;
  if (calendar?.specialization && normalizeAcademicContextText(allocation.specialization) !== normalizeAcademicContextText(calendar.specialization)) return false;
  if (calendar?.academic_year && normalizeAcademicContextText(allocation.academic_year) !== normalizeAcademicContextText(calendar.academic_year)) return false;

  const allocationYear = normalizeYearOfStudyKey(allocation.year_of_study);
  const calendarYear = normalizeYearOfStudyKey(calendar.year_of_study);
  if (calendarYear && allocationYear && allocationYear !== calendarYear) return false;

  return true;
};

const scheduleMatchesCalendarOverride = (schedule: any, calendar: any, activeBatchAllocations: any[] = [], date?: string) => {
  if (!schedule?.department_id || !calendar?.department_id) return false;
  if (schedule.department_id.toString() !== calendar.department_id.toString()) return false;

  const scheduleSemester = normalizeSemesterKey(schedule.semester);
  const calendarSemester = normalizeSemesterKey(calendar.semester);
  if (scheduleSemester && calendarSemester && scheduleSemester !== calendarSemester) return false;

  const scheduleYear = normalizeYearOfStudyKey(schedule.year_of_study);
  const calendarYear = normalizeYearOfStudyKey(calendar.year_of_study);
  if (calendarYear && scheduleYear && calendarYear !== scheduleYear) return false;
  if (
    calendar?.program &&
    schedule?.program &&
    normalizeAcademicContextText(calendar.program) !== normalizeAcademicContextText(schedule.program)
  ) return false;
  if (
    calendar?.specialization &&
    schedule?.specialization &&
    normalizeAcademicContextText(calendar.specialization) !== normalizeAcademicContextText(schedule.specialization)
  ) return false;

  const calendarHasSpecificContext = Boolean(
    calendar?.program || calendar?.batch || calendar?.specialization || calendar?.academic_year || calendar?.year_of_study,
  );
  if (!calendarHasSpecificContext) return true;

  const relevantAllocations = activeBatchAllocations.filter((allocation: any) => {
    if (schedule?.room_id != null && allocation?.room_id != null && allocation.room_id.toString() !== schedule.room_id.toString()) return false;
    if (!allocation?.department_id || allocation.department_id.toString() !== schedule.department_id.toString()) return false;

    const allocationSemester = normalizeSemesterKey(allocation.semester);
    if (scheduleSemester && allocationSemester && allocationSemester !== scheduleSemester) return false;
    if (
      schedule?.program &&
      allocation?.program &&
      normalizeAcademicContextText(allocation.program) !== normalizeAcademicContextText(schedule.program)
    ) return false;
    if (
      schedule?.specialization &&
      allocation?.specialization &&
      normalizeAcademicContextText(allocation.specialization) !== normalizeAcademicContextText(schedule.specialization)
    ) return false;
    const allocationYear = normalizeYearOfStudyKey(allocation.year_of_study);
    if (scheduleYear && allocationYear && allocationYear !== scheduleYear) return false;

    if (date && allocation?.start_date && allocation?.end_date) {
      const allocationStart = normalizeIsoDate(allocation.start_date);
      const allocationEnd = normalizeIsoDate(allocation.end_date);
      if (allocationStart && allocationEnd && (allocationStart > date || allocationEnd < date)) return false;
    }

    return true;
  });

  if (relevantAllocations.length === 0) return true;
  return relevantAllocations.some((allocation: any) => allocationMatchesCalendarContext(allocation, calendar));

};

const filterSchedulesByAcademicCalendar = async (schedules: any[], date: string) => {
  const normalizedDate = normalizeIsoDate(date);
  if (!normalizedDate || !Array.isArray(schedules) || schedules.length === 0) return schedules;

  const activeExamCalendars = await db.prepare(`
    SELECT id, department_id, program, batch, specialization, academic_year, year_of_study, semester, event_type, title, start_date, end_date
    FROM academic_calendars
    WHERE start_date <= ? AND end_date >= ?
  `).all(normalizedDate, normalizedDate) as any[];

  const examinationCalendars = activeExamCalendars.filter(isExaminationCalendarEvent);
  if (examinationCalendars.length === 0) return schedules;

  const activeBatchAllocations = await db.prepare(`
    SELECT id, academic_calendar_id, room_id, department_id, program, batch, specialization, academic_year, year_of_study, semester, start_date, end_date, status
    FROM batch_room_allocations
    WHERE start_date <= ? AND end_date >= ? AND status != ?
  `).all(normalizedDate, normalizedDate, "Released") as any[];

  return schedules.filter(schedule =>
    !examinationCalendars.some(calendar => scheduleMatchesCalendarOverride(schedule, calendar, activeBatchAllocations, normalizedDate))
  );
};

const getEffectiveSchedulesForDate = async (
  date: string,
  predicate?: (schedule: any) => boolean,
) => {
  const normalizedDate = normalizeIsoDate(date);
  if (!normalizedDate) return [] as any[];

  const dayOfWeek = getDayOfWeekForDate(normalizedDate);
  const daySchedules = await db.prepare(`SELECT * FROM schedules WHERE day_of_week = ?`).all(dayOfWeek) as any[];
  const deduplicatedSchedules = deduplicateSchedules(daySchedules).kept;
  const filteredSchedules = predicate ? deduplicatedSchedules.filter(predicate) : deduplicatedSchedules;
  return filterSchedulesByAcademicCalendar(filteredSchedules, normalizedDate);
};

const initializeNotificationsTable = async () => {
  const idDefinition = db.dialect === "postgres" ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const timestampType = db.dialect === "postgres" ? "TIMESTAMP" : "DATETIME";

  await db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id ${idDefinition},
      target_role TEXT,
      target_name TEXT,
      target_user_id INTEGER,
      target_department TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await ensureColumn("notifications", "target_user_id", "INTEGER");
  await ensureColumn("notifications", "target_department", "TEXT");
  await db.exec("CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications (created_at DESC, id DESC)");
};

const ensureNotificationReadsTable = async () => {
  const timestampType = db.dialect === "postgres" ? "TIMESTAMP" : "DATETIME";

  await db.exec(`
    CREATE TABLE IF NOT EXISTS notification_reads (
      notification_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      read_at ${timestampType} DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (notification_id, user_id),
      FOREIGN KEY(notification_id) REFERENCES notifications(id),
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);
  await db.exec("CREATE INDEX IF NOT EXISTS idx_notification_reads_user_notification ON notification_reads (user_id, notification_id)");
};

const initializeBookingActivityTable = async () => {
  const idDefinition = db.dialect === "postgres" ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const timestampType = db.dialect === "postgres" ? "TIMESTAMP" : "DATETIME";

  await db.exec(`
    CREATE TABLE IF NOT EXISTS booking_activity (
      id ${idDefinition},
      booking_id INTEGER,
      request_group_id TEXT,
      actor_name TEXT,
      actor_role TEXT,
      action_type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT,
      status_from TEXT,
      status_to TEXT,
      room_id_from INTEGER,
      room_id_to INTEGER,
      note_text TEXT,
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP
    );
  `);
};

const ensureBookingAlternativesTable = async () => {
  const idDefinition = db.dialect === "postgres" ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const timestampType = db.dialect === "postgres" ? "TIMESTAMP" : "DATETIME";

  await db.exec(`
    CREATE TABLE IF NOT EXISTS booking_alternatives (
      id ${idDefinition},
      booking_id INTEGER,
      request_group_id TEXT,
      status TEXT DEFAULT 'Pending Response',
      suggested_date TEXT,
      suggested_start_time TEXT,
      suggested_end_time TEXT,
      suggested_capacity INTEGER,
      suggested_room_type TEXT,
      suggested_building TEXT,
      suggested_room_count INTEGER,
      suggestion_note TEXT,
      internal_candidate_room_ids TEXT,
      response_note TEXT,
      created_by TEXT,
      created_role TEXT,
      responded_by TEXT,
      responded_role TEXT,
      responded_at ${timestampType},
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP,
      updated_at ${timestampType} DEFAULT CURRENT_TIMESTAMP
    );
  `);
};

const initializeTemporaryRoomAllocationsTable = async () => {
  const idDefinition = db.dialect === "postgres" ? "SERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const timestampType = db.dialect === "postgres" ? "TIMESTAMP" : "DATETIME";

  await db.exec(`
    CREATE TABLE IF NOT EXISTS temporary_room_allocations (
      id ${idDefinition},
      booking_id INTEGER NOT NULL,
      request_group_id TEXT,
      room_id INTEGER NOT NULL,
      temporary_department_id INTEGER NOT NULL,
      original_department_id INTEGER,
      approved_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      purpose TEXT,
      request_type TEXT,
      allocation_note TEXT,
      assigned_by TEXT,
      assigned_role TEXT,
      released_at ${timestampType},
      status TEXT DEFAULT 'Upcoming',
      created_at ${timestampType} DEFAULT CURRENT_TIMESTAMP,
      updated_at ${timestampType} DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(booking_id)
    );
  `);
};

// Schema initialization is per server instance; retry on failure without
// repeating DDL and metadata lookups for each booking notification.
const onceInitialized = (initialize: () => Promise<void>) => {
  let pending: Promise<void> | null = null;
  return () => {
    if (!pending) pending = initialize().catch(error => { pending = null; throw error; });
    return pending;
  };
};
const ensureNotificationsTable = onceInitialized(initializeNotificationsTable);
const ensureBookingActivityTable = onceInitialized(initializeBookingActivityTable);
const ensureTemporaryRoomAllocationsTable = onceInitialized(initializeTemporaryRoomAllocationsTable);

await ensureNotificationsTable();
await ensureNotificationReadsTable();
await ensureBookingActivityTable();
await ensureBookingAlternativesTable();
await ensureTemporaryRoomAllocationsTable();
await ensureReservationGuard(db);

const createNotification = async (
  targetRole: string | null,
  targetName: string | null,
  title: string,
  message: string,
  targetDepartment: string | null = null,
  targetUserId: string | number | null = null,
) => {
  await ensureNotificationsTable();
  await db.prepare("INSERT INTO notifications (target_role, target_name, target_user_id, target_department, title, message) VALUES (?, ?, ?, ?, ?, ?)")
    .run(targetRole, targetName, targetUserId, targetDepartment, title, message);
};

const createRequesterNotification = async (booking: any, title: string, message: string) => {
  await createNotification(null, booking?.faculty_name || null, title, message, null, booking?.requester_user_id || null);
};

const createRoleNotifications = async (targets: Array<{ role: string; department?: string | null }>, title: string, message: string) => {
  if (!targets.length) return;
  await ensureNotificationsTable();
  const values = targets.flatMap(target => [target.role, null, null, target.department || null, title, message]);
  await db.prepare(`INSERT INTO notifications (target_role, target_name, target_user_id, target_department, title, message) VALUES ${targets.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}`).run(...values);
};

const createBookingActivityLog = async (
  booking: any,
  actor: { name?: string | null; role?: string | null } | null,
  payload: {
    actionType: string;
    title: string;
    message?: string | null;
    statusFrom?: string | null;
    statusTo?: string | null;
    roomIdFrom?: string | number | null;
    roomIdTo?: string | number | null;
    noteText?: string | null;
  }
) => {
  await ensureBookingActivityTable();
  await db.prepare(`
    INSERT INTO booking_activity (
      booking_id,
      request_group_id,
      actor_name,
      actor_role,
      action_type,
      title,
      message,
      status_from,
      status_to,
      room_id_from,
      room_id_to,
      note_text
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    booking?.id ?? null,
    booking?.request_group_id ?? null,
    actor?.name ?? null,
    actor?.role ?? null,
    payload.actionType,
    payload.title,
    payload.message ?? null,
    payload.statusFrom ?? null,
    payload.statusTo ?? null,
    payload.roomIdFrom ?? null,
    payload.roomIdTo ?? null,
    payload.noteText ?? null,
  );
};

const getDepartmentNameById = async (departmentId?: string | number | null) => {
  if (!departmentId) return null;
  const department = await db.prepare("SELECT name FROM departments WHERE id = ?").get(departmentId) as any;
  return department?.name || null;
};

const getSchoolRecordByName = async (schoolName?: string | null) => {
  const normalizedSchoolName = schoolName?.toString().trim() || "";
  if (!normalizedSchoolName) return null;
  return await db.prepare(`
    SELECT id, name
    FROM schools
    WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
    LIMIT 1
  `).get(normalizedSchoolName) as any;
};

const getDepartmentScopeByName = async (departmentName?: string | null) => {
  const normalizedDepartmentName = departmentName?.toString().trim() || "";
  if (!normalizedDepartmentName) {
    return { department: null as any, schoolId: null as any, departmentIdsInSchool: [] as string[] };
  }

  const department = await db.prepare(`
    SELECT id, name, school_id
    FROM departments
    WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
    LIMIT 1
  `).get(normalizedDepartmentName) as any;

  if (!department) {
    return { department: null as any, schoolId: null as any, departmentIdsInSchool: [] as string[] };
  }

  if (!department.school_id) {
    return { department, schoolId: null as any, departmentIdsInSchool: [department.id?.toString()].filter(Boolean) as string[] };
  }

  const siblingDepartments = await db.prepare(`
    SELECT id
    FROM departments
    WHERE school_id = ?
  `).all(department.school_id) as any[];

  return {
    department,
    schoolId: department.school_id,
    departmentIdsInSchool: siblingDepartments
      .map((item: any) => item?.id?.toString())
      .filter(Boolean),
  };
};

const getScopedDepartmentIdsForUser = async (user?: any) => {
  const role = normalizeRoleLabel(user?.role);
  if (!role || isAdminRole(role) || isExecutiveViewRole(role) || ["Dean (P&M)", "Deputy Dean (P&M)", "Infrastructure Manager", "Maintenance Staff"].includes(role)) {
    return null;
  }

  if (["HOD", "Timetable Coordinator", "Faculty", "Event Coordinator"].includes(role)) {
    const scope = await getDepartmentScopeByName(user?.department);
    return scope.department?.id != null ? [scope.department.id.toString()] : [];
  }

  if (role === "Dean") {
    const accessibleSchoolIds = Array.from(getAccessibleSchoolIdSet(user));
    if (accessibleSchoolIds.length > 0) {
      const placeholders = accessibleSchoolIds.map(() => "?").join(", ");
      const departments = await db.prepare(`
        SELECT id
        FROM departments
        WHERE school_id IN (${placeholders})
      `).all(...accessibleSchoolIds) as any[];
      return departments.map((department: any) => department?.id?.toString()).filter(Boolean);
    }

    const scopedSchool = user?.school
      ? await getSchoolRecordByName(user.school)
      : null;
    if (scopedSchool?.id) {
      const departments = await db.prepare(`
        SELECT id
        FROM departments
        WHERE school_id = ?
      `).all(scopedSchool.id) as any[];
      return departments.map((department: any) => department?.id?.toString()).filter(Boolean);
    }

    const scope = await getDepartmentScopeByName(user?.department);
    return scope.departmentIdsInSchool || [];
  }

  return null;
};

const getScopedMappedRoomIdsForUser = async (user?: any) => {
  const departmentIds = await getScopedDepartmentIdsForUser(user);
  if (departmentIds == null) return null;
  if (departmentIds.length === 0) return new Set<string>();

  const placeholders = departmentIds.map(() => "?").join(", ");
  const mappedRows = await db.prepare(`
    SELECT DISTINCT room_id
    FROM department_allocations
    WHERE room_id IS NOT NULL
      AND department_id IN (${placeholders})
  `).all(...departmentIds) as any[];

  return new Set(mappedRows.map((row: any) => row?.room_id?.toString()).filter(Boolean));
};

const normalizeUserPayload = async (payload: any, existingItem?: any) => {
  const nextPayload = { ...(existingItem || {}), ...(payload || {}) };
  nextPayload.full_name = nextPayload.full_name?.toString().trim() || "";
  nextPayload.employee_id = nextPayload.employee_id?.toString().trim() || "";
  nextPayload.role = normalizeRoleLabel(nextPayload.role);
  nextPayload.email = nextPayload.email?.toString().trim().toLowerCase() || "";
  nextPayload.school = nextPayload.school?.toString().trim() || "";
  nextPayload.department = nextPayload.department?.toString().trim() || "";
  nextPayload.designation = nextPayload.designation?.toString().trim() || null;
  nextPayload.mobile_number = nextPayload.mobile_number?.toString().trim() || null;
  nextPayload.responsibilities = nextPayload.responsibilities?.toString().trim() || null;
  nextPayload.access_limits = nextPayload.access_limits?.toString().trim() || null;
  nextPayload.access_paths = nextPayload.access_paths?.toString().trim() || null;
  nextPayload.dashboard_view_mode = normalizeDashboardViewMode(nextPayload.dashboard_view_mode);

  if (!nextPayload.full_name) throw new Error("Full name is required.");
  if (!nextPayload.employee_id) throw new Error("Employee ID is required.");
  if (!nextPayload.role) throw new Error("Role is required.");
  if (!nextPayload.email) throw new Error("Email address is required.");

  const role = normalizeRoleLabel(nextPayload.role);
  const normalizedRequestedAccessType = normalizeUserAccessTypeValue(nextPayload.access_type);
  const requestedAccessScope = nextPayload.access_scope?.toString().trim() || "";
  const requestedSchoolValues = Array.from(new Set([
    ...parseDelimitedValues(nextPayload.assigned_school_ids),
    ...parseDelimitedValues(nextPayload.assigned_schools),
    ...(nextPayload.school ? [nextPayload.school] : []),
  ]));
  const requestedDepartmentValues = Array.from(new Set([
    ...parseDelimitedValues(nextPayload.assigned_department_ids),
    ...parseDelimitedValues(nextPayload.assigned_departments),
    ...(nextPayload.department ? [nextPayload.department] : []),
  ]));

  const resolvedSchoolRecords = await resolveSchoolRecordsFromValues(requestedSchoolValues);
  const resolvedDepartmentRecords = await resolveDepartmentRecordsFromValues(requestedDepartmentValues);
  const inferredSchoolIdsFromDepartments = Array.from(new Set(
    resolvedDepartmentRecords
      .map((department: any) => department?.school_id?.toString())
      .filter(Boolean),
  ));
  const inferredSchoolRecords = inferredSchoolIdsFromDepartments.length === 0
    ? []
    : (await Promise.all(
        inferredSchoolIdsFromDepartments.map(async (schoolId) =>
          await db.prepare("SELECT id, name, school_id FROM schools WHERE id = ?").get(schoolId) as any
        ),
      )).filter(Boolean);
  const mergedSchoolRecords = [...resolvedSchoolRecords];
  inferredSchoolRecords.forEach((school) => {
    if (!mergedSchoolRecords.some((item) => item.id === school.id)) {
      mergedSchoolRecords.push(school);
    }
  });

  if (resolvedSchoolRecords.length > 0 && resolvedDepartmentRecords.some((department: any) =>
    !resolvedSchoolRecords.some((school: any) => idsEqual(school.id, department.school_id))
  )) {
    throw new Error("One or more selected departments do not belong to the selected schools.");
  }

  if (DEPARTMENT_SCOPE_ROLE_VALUES.has(role) && resolvedDepartmentRecords.length === 0 && !nextPayload.department) {
    throw new Error(`${role} users must be linked to a department.`);
  }
  if (SCHOOL_SCOPE_ROLE_VALUES.has(role) && mergedSchoolRecords.length === 0 && !nextPayload.school) {
    throw new Error(`${role} users must be linked to a school.`);
  }

  const primarySchoolCandidate = nextPayload.primary_school_id?.toString().trim()
    || nextPayload.primary_school?.toString().trim()
    || nextPayload.school?.toString().trim()
    || "";
  const primaryDepartmentCandidate = nextPayload.primary_department_id?.toString().trim()
    || nextPayload.primary_department?.toString().trim()
    || nextPayload.department?.toString().trim()
    || "";
  const normalizedPrimarySchoolCandidate = primarySchoolCandidate.toLowerCase();
  const normalizedPrimaryDepartmentCandidate = primaryDepartmentCandidate.toLowerCase();
  const primarySchoolRecord = mergedSchoolRecords.find((school: any) =>
    school.id?.toString() === primarySchoolCandidate
    || school.school_id?.toString().trim().toLowerCase() === normalizedPrimarySchoolCandidate
    || school.name?.toString().trim().toLowerCase() === normalizedPrimarySchoolCandidate
  ) || mergedSchoolRecords[0] || null;
  const primaryDepartmentRecord = resolvedDepartmentRecords.find((department: any) =>
    department.id?.toString() === primaryDepartmentCandidate
    || department.department_id?.toString().trim().toLowerCase() === normalizedPrimaryDepartmentCandidate
    || department.name?.toString().trim().toLowerCase() === normalizedPrimaryDepartmentCandidate
  ) || resolvedDepartmentRecords[0] || null;

  nextPayload.assigned_school_ids = mergedSchoolRecords.map((school: any) => school.id?.toString()).filter(Boolean).join(",");
  nextPayload.assigned_schools = mergedSchoolRecords.map((school: any) => school.name).filter(Boolean).join(", ");
  nextPayload.primary_school_id = primarySchoolRecord?.id?.toString() || null;
  nextPayload.primary_school = primarySchoolRecord?.name || null;
  nextPayload.assigned_department_ids = resolvedDepartmentRecords.map((department: any) => department.id?.toString()).filter(Boolean).join(",");
  nextPayload.assigned_departments = resolvedDepartmentRecords.map((department: any) => department.name).filter(Boolean).join(", ");
  nextPayload.primary_department_id = primaryDepartmentRecord?.id?.toString() || null;
  nextPayload.primary_department = primaryDepartmentRecord?.name || null;
  nextPayload.school = primarySchoolRecord?.name || null;
  nextPayload.department = primaryDepartmentRecord?.name || null;

  let derivedAccessType = normalizedRequestedAccessType;
  let derivedAccessScope = requestedAccessScope;

  if (normalizedRequestedAccessType === "Global") {
    derivedAccessType = "Global";
    derivedAccessScope = requestedAccessScope || "All";
  } else if (normalizedRequestedAccessType === "School") {
    derivedAccessType = "School";
    derivedAccessScope = requestedAccessScope || mergedSchoolRecords.map((school: any) => school.name).join(", ") || nextPayload.school || "";
  } else if (normalizedRequestedAccessType === "Department") {
    derivedAccessType = "Department";
    derivedAccessScope = requestedAccessScope || resolvedDepartmentRecords.map((department: any) => department.name).join(", ") || nextPayload.department || "";
  } else if (!derivedAccessType) {
    if (resolvedDepartmentRecords.length > 0 || nextPayload.department) {
      derivedAccessType = "Department";
      derivedAccessScope = resolvedDepartmentRecords.map((department: any) => department.name).join(", ") || nextPayload.department || requestedAccessScope || "";
    } else if (mergedSchoolRecords.length > 0 || nextPayload.school) {
      derivedAccessType = "School";
      derivedAccessScope = mergedSchoolRecords.map((school: any) => school.name).join(", ") || nextPayload.school || requestedAccessScope || "";
    } else {
      derivedAccessType = "Global";
      derivedAccessScope = requestedAccessScope || "All";
    }
  }

  nextPayload.access_type = derivedAccessType || null;
  nextPayload.access_scope = derivedAccessScope || null;
  if (isExecutiveViewRole(role)) {
    if (!nextPayload.dashboard_view_mode) {
      nextPayload.dashboard_view_mode = "Visual";
    }
    if (nextPayload.dashboard_view_mode && !DASHBOARD_VIEW_MODE_VALUES.has(nextPayload.dashboard_view_mode)) {
      nextPayload.dashboard_view_mode = "Visual";
    }
  } else {
    nextPayload.dashboard_view_mode = null;
  }

  return nextPayload;
};

// A user can be linked to at most one Official Directory record, and an
// official can be linked to at most one user. Keep this link inside the user
// save transaction so an invalid selection cannot leave behind a new user.
const normalizeRequestedOfficialId = (value: any): number | null => {
  const text = value?.toString().trim();
  if (!text) return null;
  const id = Number(text);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Select a valid Official Directory record.");
  }
  return id;
};

const syncUserOfficialLink = async (database: DatabaseClient, userId: number | string, officialId: number | null) => {
  if (officialId !== null) {
    const selectedOfficial = await database.prepare("SELECT id, linked_user_id FROM officials WHERE id = ?").get(officialId) as any;
    if (!selectedOfficial) {
      throw new Error("The selected Official Directory record no longer exists. Refresh and select it again.");
    }
    if (selectedOfficial.linked_user_id && !idsEqual(selectedOfficial.linked_user_id, userId)) {
      throw new Error("The selected Official Directory record is already linked to another user. Edit that existing user instead, or correct the link in Official Directory first.");
    }
  }

  // Selecting "No official record" deliberately unlinks the account. When a
  // different official is selected, remove the old link before setting the
  // new one to satisfy officials.linked_user_id UNIQUE.
  if (officialId === null) {
    await database.prepare("UPDATE officials SET linked_user_id = NULL WHERE linked_user_id = ?").run(userId);
  } else {
    await database.prepare("UPDATE officials SET linked_user_id = NULL WHERE linked_user_id = ? AND id <> ?")
      .run(userId, officialId);
  }
  if (officialId !== null) {
    await database.prepare("UPDATE officials SET linked_user_id = ? WHERE id = ?").run(userId, officialId);
  }
};

const backfillNotificationsIfEmpty = async () => {
  await ensureNotificationsTable();
  await ensureNotificationReadsTable();
  const notificationCount = await db.prepare("SELECT COUNT(*) as count FROM notifications").get() as any;
  if ((notificationCount?.count || 0) > 0) return;

  const bookings = await db.prepare("SELECT * FROM bookings ORDER BY id ASC").all() as any[];
  for (const booking of bookings) {
    const bookingLabel = booking.event_name || "room request";
    const bookingTime = booking.date && booking.start_time && booking.end_time
      ? `${booking.date} from ${booking.start_time} to ${booking.end_time}`
      : booking.date || "the selected slot";
    const departmentName = await getDepartmentNameById(booking.department_id);

    if (booking.status === "Pending") {
      await createRequesterNotification(booking, "Room request submitted", `${bookingLabel} was submitted for approval for ${bookingTime}.`);
      await notifyBookingAuthorities(booking, "New room request", `${booking.faculty_name} requested ${bookingLabel} on ${bookingTime}.`);
      continue;
    }

    if (booking.status === "HOD Recommended") {
      await createRequesterNotification(booking, "Request recommended", `${bookingLabel} was recommended by HOD for ${bookingTime}.`);
      await createNotification("Dean (P&M)", null, "Request recommended", `${bookingLabel} was recommended by HOD for ${bookingTime}.`);
      await createNotification("Deputy Dean (P&M)", null, "Request recommended", `${bookingLabel} was recommended by HOD for ${bookingTime}.`);
      if (departmentName) {
        await createNotification("HOD", null, "Request recommended", `${bookingLabel} was recommended by HOD for ${bookingTime}.`, departmentName);
      }
      continue;
    }

    if (booking.status === "Approved") {
      await createRequesterNotification(booking, "Room booking approved", `${bookingLabel} was approved for ${bookingTime}.`);
      continue;
    }

    if (booking.status === "Rejected" || booking.status === "Postponed") {
      await createRequesterNotification(booking, `Request ${booking.status}`, `${bookingLabel} was marked as ${booking.status.toLowerCase()} for ${bookingTime}.`);
    }
  }
};

const getNotificationAudienceParams = (user: any) => {
  const normalizedRole = normalizeRoleLabel(user?.role);
  const normalizedRoleAliases = Array.from(new Set([
    normalizedRole,
    user?.role?.toString().trim() || null,
  ].filter(Boolean)));
  const normalizedName = user?.name?.toString().trim().toLowerCase() || null;
  const normalizedDepartments = Array.from(new Set([
    user?.department?.toString().trim().toLowerCase() || null,
    ...(Array.isArray(user?.assigned_departments) ? user.assigned_departments : [])
      .map((department: any) => department?.toString().trim().toLowerCase())
      .filter(Boolean),
  ].filter(Boolean)));

  return { normalizedRoleAliases, normalizedName, normalizedDepartments };
};

const getNotificationsForUser = async (user: any, limit = 20) => {
  await ensureNotificationsTable();
  await ensureNotificationReadsTable();
  const { normalizedRoleAliases, normalizedName, normalizedDepartments } = getNotificationAudienceParams(user);

  const normalizedRoles = normalizedRoleAliases.map(role => role.toLowerCase());
  const rolePlaceholders = normalizedRoles.map(() => "?").join(", ");
  const departmentPlaceholders = normalizedDepartments.map(() => "?").join(", ");
  const roleAudienceClause = normalizedRoles.length > 0
    ? `LOWER(TRIM(COALESCE(n.target_role, ''))) IN (${rolePlaceholders})
       AND (n.target_department IS NULL OR n.target_department = ''${normalizedDepartments.length > 0 ? ` OR LOWER(TRIM(n.target_department)) IN (${departmentPlaceholders})` : ""})`
    : "1 = 0";

  const notifications = await db.prepare(`
    SELECT
      n.*,
      CASE WHEN nr.notification_id IS NULL THEN 0 ELSE 1 END as is_read
    FROM notifications n
    LEFT JOIN notification_reads nr
      ON nr.notification_id = n.id
      AND nr.user_id = ?
    WHERE (n.target_role IS NULL AND n.target_name IS NULL AND n.target_user_id IS NULL AND n.target_department IS NULL)
      OR n.target_user_id = ?
      OR (n.target_user_id IS NULL AND LOWER(TRIM(COALESCE(n.target_name, ''))) = ?)
      OR (${roleAudienceClause})
    ORDER BY n.created_at DESC, n.id DESC
    LIMIT ?
  `).all(user.id, user.id, normalizedName, ...normalizedRoles, ...normalizedDepartments, limit);

  return notifications;
};

const markAllNotificationsRead = async (user: any, notificationIds?: number[]) => {
  await ensureNotificationsTable();
  await ensureNotificationReadsTable();
  const normalizedIds = Array.isArray(notificationIds)
    ? notificationIds.map(id => parseInt(id as any, 10)).filter(id => Number.isInteger(id) && id > 0)
    : [];
  const visibleNotificationIds = (await getNotificationsForUser(user, 1000))
    .map((notification: any) => notification.id)
    .filter((id: number) => normalizedIds.length === 0 || normalizedIds.includes(id));

  if (visibleNotificationIds.length === 0) return;

  const insertSql = `
    INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
  `;

  await db.transaction(async (transactionDb) => {
    const insertRead = transactionDb.prepare(insertSql);
    for (const id of visibleNotificationIds) {
      await insertRead.run(id, user.id);
    }
  });
};

app.use(express.json({ limit: "75mb" }));
app.use(cookieParser());
app.use("/uploads", express.static(uploadsRoot));
app.use((err: any, _req: any, res: any, next: any) => {
  if (!err) return next();
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Uploaded file is too large. Please upload a smaller CV or faculty photo file." });
  }
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ error: "Invalid request body." });
  }
  return next(err);
});
app.use((req, res, next) => {
  const requestOrigin = normalizeOrigin(typeof req.headers.origin === "string" ? req.headers.origin : "");

  if (requestOrigin && allowedOrigins.has(requestOrigin)) {
    res.header("Access-Control-Allow-Origin", requestOrigin);
    res.header("Access-Control-Allow-Credentials", "true");
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.header("Vary", "Origin");

    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }
  }

  next();
});

app.use((_req: any, res: any, next: any) => {
  // A pool can be connected even when an idempotent startup migration or seed
  // operation reports an error.  In that case the existing database remains
  // usable, so do not turn every API request into a 503.  Only block requests
  // when creating the database client itself failed.
  if (dbInitializationError && !db) {
    return res.status(503).json({ error: "Service unavailable: database could not be initialized." });
  }
  next();
});

const getAuthCookieOptions = () => ({
  httpOnly: true,
  secure: isProduction,
  sameSite: "lax" as const,
  path: "/",
});

const getAuthSessionCookieOptions = () => ({
  ...getAuthCookieOptions(),
  maxAge: AUTH_COOKIE_MAX_AGE_MS,
});

const createAuthToken = (sessionUser: any) => {
  // A session restored from an existing JWT can include registered JWT claims
  // (`exp` and `iat`).  `jsonwebtoken` must generate these itself when
  // `expiresIn` is supplied, otherwise it throws and terminates the request.
  const { exp: _exp, iat: _iat, nbf: _nbf, ...payload } = sessionUser || {};
  return jwt.sign(payload, JWT_SECRET, { expiresIn: AUTH_TOKEN_EXPIRY });
};

const getTokenCandidates = (req: any) => {
  const candidates = new Set<string>();
  const parsedToken = req.cookies?.token?.toString?.().trim();
  if (parsedToken) candidates.add(parsedToken);
  const authorization = req.headers?.authorization?.toString?.().trim() || "";
  if (/^Bearer\s+/i.test(authorization)) {
    const bearerToken = authorization.replace(/^Bearer\s+/i, "").trim();
    if (bearerToken) candidates.add(bearerToken);
  }
  const rawCookieHeader = req.headers?.cookie?.toString?.() || "";
  rawCookieHeader.split(";").forEach((part: string) => {
    const [name, ...valueParts] = part.trim().split("=");
    if (name === "token") {
      const value = valueParts.join("=").trim();
      if (value) candidates.add(decodeURIComponent(value));
    }
  });
  return Array.from(candidates);
};

const resolveSessionFromRequest = async (req: any) => {
  for (const token of getTokenCandidates(req)) {
    let decoded: any;
    let shouldRenew = false;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (error: any) {
      if (error?.name !== "TokenExpiredError") continue;
      try {
        const expiredToken = jwt.verify(token, JWT_SECRET, { ignoreExpiration: true }) as any;
        const expiredAt = Number(expiredToken?.exp || 0);
        const secondsSinceExpiry = Math.floor(Date.now() / 1000) - expiredAt;
        if (!expiredAt || secondsSinceExpiry < 0 || secondsSinceExpiry > AUTH_TOKEN_RENEWAL_GRACE_SECONDS) continue;
        decoded = expiredToken;
        shouldRenew = true;
      } catch {
        continue;
      }
    }

    try {
      const userId = decoded?.id;
      if (!userId) return decoded;
      const user = await db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as any;
      if (user) {
        if (shouldRenew) req.__renewAuthToken = true;
        return await getUserSessionPayload(user);
      }
    } catch {
      // The token is already cryptographically verified. A transient database
      // lookup failure must not be reported to the user as a session expiry.
      return decoded;
    }
  }
  return null;
};

// Auth Middleware
const authenticate = async (req: any, res: any, next: any) => {
  const user = await resolveSessionFromRequest(req);
  if (!user) {
    res.clearCookie("token", getAuthCookieOptions());
    return res.status(401).json({ error: "Session expired. Please log in again." });
  }
  if (req.__renewAuthToken) {
    res.cookie("token", createAuthToken(user), getAuthSessionCookieOptions());
  }
  req.user = user;
  next();
};

app.use("/api/camera-streams", authenticate, express.static(cameraStreamRoot, {
  setHeaders: (res) => {
    res.setHeader("Cache-Control", "no-store");
  },
}));

const getAIResponseText = async (response: any) => {
  const textValue = response?.text;
  if (typeof textValue === "function") return await textValue.call(response);
  if (typeof textValue === "string") return textValue;
  if (typeof response?.response?.text === "function") return await response.response.text();
  throw new Error("AI response did not include readable text.");
};

const parseAIJsonResponse = (text: string) => {
  let cleanText = text.trim();
  if (cleanText.includes("```json")) {
    cleanText = cleanText.split("```json")[1].split("```")[0];
  } else if (cleanText.includes("```")) {
    cleanText = cleanText.split("```")[1].split("```")[0];
  }
  return JSON.parse(cleanText);
};

const composeDashboardInsightFallback = (stats: any, schoolReports: any[]) => {
  const topSchool = (Array.isArray(schoolReports) ? schoolReports : [])
    .filter((school: any) => school?.name && school.name !== "Unmapped")
    .sort((a: any, b: any) => (Number(b?.avgUtilization) || 0) - (Number(a?.avgUtilization) || 0))[0];

  if (!topSchool) {
    return "No school utilization data is available yet. Add room allocations, schedules, or approved bookings to populate live insights.";
  }

  const summaryParts = [
    `${topSchool.name} is currently at ${Number(topSchool?.avgUtilization) || 0}% average utilization.`,
    `${stats?.availableNow || 0} rooms are available right now.`,
  ];

  if ((stats?.pendingBookings || 0) > 0) {
    summaryParts.push(`${stats.pendingBookings} pending booking request${stats.pendingBookings === 1 ? "" : "s"} need review.`);
  }
  if ((stats?.equipmentIssues || 0) > 0) {
    summaryParts.push(`${stats.equipmentIssues} maintenance issue${stats.equipmentIssues === 1 ? "" : "s"} need attention.`);
  }

  return summaryParts.join(" ");
};

const composeDigitalTwinOptimizationFallback = (summary: any) => {
  const totalRooms = Number(summary?.totals?.rooms) || 0;
  const scheduledNow = Number(summary?.live?.scheduledNow) || 0;
  const bookedNow = Number(summary?.live?.bookedNow) || 0;
  const maintenanceRooms = Number(summary?.live?.maintenanceRooms) || 0;
  const availableNow = Number(summary?.live?.availableNow) || 0;
  const activeRooms = scheduledNow + bookedNow;
  const efficiencyScore = totalRooms > 0
    ? Math.max(10, Math.min(100, Math.round(((activeRooms + availableNow) / totalRooms) * 100 - maintenanceRooms)))
    : 45;
  const topBuildings = Array.isArray(summary?.topBuildings) ? summary.topBuildings : [];
  const topBuildingLabel = topBuildings[0]?.name ? `${topBuildings[0].name}` : "the busiest building";

  const recommendations = [
    `Prioritize timetable balancing for ${topBuildingLabel} to reduce concentrated peak load and improve room spread across other buildings.`,
    `Convert rooms with repeated low usage into flexible shared pools for elective, lab support, and event overflow slots.`,
    `Auto-tag maintenance-prone rooms for proactive checks before daily peak hours to avoid avoidable schedule disruptions.`,
  ];

  const futureForecast = maintenanceRooms > 0
    ? "If maintenance backlog is reduced and low-usage rooms are rebalanced, utilization consistency should improve over the next 2-4 weeks."
    : "Current infrastructure is stable; adding periodic balancing of schedules and bookings should increase effective utilization in upcoming weeks.";

  const simulationImpact = totalRooms > 0
    ? `Simulated rebalancing indicates up to ${Math.max(4, Math.min(18, Math.round((activeRooms / Math.max(totalRooms, 1)) * 20)))}% improvement in peak-slot distribution.`
    : "Simulation baseline is limited because room inventory is still being populated.";

  return {
    recommendations,
    futureForecast,
    efficiencyScore,
    simulationImpact,
    source: "fallback",
  };
};

const normalizeDigitalTwinOptimizationResponse = (payload: any, fallback: any) => {
  const recommendations = Array.isArray(payload?.recommendations)
    ? payload.recommendations.map((item: any) => item?.toString?.().trim()).filter(Boolean)
    : [];
  const futureForecast = payload?.futureForecast?.toString?.().trim() || "";
  const simulationImpact = payload?.simulationImpact?.toString?.().trim() || "";
  const rawScore = Number(payload?.efficiencyScore);
  const efficiencyScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : NaN;

  if (recommendations.length === 0 || !futureForecast || !Number.isFinite(efficiencyScore)) {
    return fallback;
  }

  return {
    recommendations: recommendations.slice(0, 6),
    futureForecast,
    efficiencyScore,
    simulationImpact: simulationImpact || fallback.simulationImpact,
    source: "ai",
  };
};

const composeUtilizationOptimizationFallback = (snapshot: any[]) => {
  const rows = Array.isArray(snapshot) ? snapshot : [];
  const underused = rows
    .filter((row: any) => Number(row?.util) < 40)
    .sort((a: any, b: any) => Number(a?.util || 0) - Number(b?.util || 0))
    .slice(0, 8);

  if (!underused.length) {
    return [
      {
        title: "Maintain Balanced Usage",
        suggestion: "Current utilization distribution is relatively balanced. Continue monitoring weekly and rotate low-demand sessions across buildings to prevent clustering.",
        impact: "Medium",
      },
      {
        title: "Reserve Flexible Rooms",
        suggestion: "Keep a small pool of multi-purpose rooms available for ad-hoc events and overflow labs to improve response time for urgent requests.",
        impact: "Medium",
      },
      {
        title: "Track Booking-to-Use Variance",
        suggestion: "Compare approved bookings against actual usage and tighten approval windows where repeated no-shows are observed.",
        impact: "Low",
      },
    ];
  }

  const lowestRooms = underused.slice(0, 3).map((row: any) => row?.room).filter(Boolean).join(", ");
  const lowDept = underused
    .reduce((acc: Record<string, number>, row: any) => {
      const key = row?.dept?.toString?.().trim() || "Unmapped";
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
  const focusDept = Object.entries(lowDept).sort((a, b) => Number(b[1]) - Number(a[1]))[0]?.[0] || "target departments";

  return [
    {
      title: "Rebalance Underused Rooms",
      suggestion: `Prioritize timetable reallocation for low-usage rooms (${lowestRooms || "identified rooms"}) by moving repeat sessions from overloaded spaces into these rooms.`,
      impact: "High",
    },
    {
      title: "Department Scheduling Window",
      suggestion: `Introduce a focused scheduling review with ${focusDept} to spread class timings across the day and reduce concentration in peak slots.`,
      impact: "High",
    },
    {
      title: "Demand-Based Room Pooling",
      suggestion: "Convert chronically underused rooms into a shared pool for electives, tutorials, and seminar overflow with weekly utilization tracking.",
      impact: "Medium",
    },
  ];
};

const normalizeUtilizationOptimizationResponse = (payload: any, fallback: any[]) => {
  const suggestions = Array.isArray(payload?.suggestions)
    ? payload.suggestions
    : Array.isArray(payload)
      ? payload
      : [];

  const normalized = suggestions
    .map((item: any) => ({
      title: item?.title?.toString?.().trim() || "",
      suggestion: item?.suggestion?.toString?.().trim() || "",
      impact: item?.impact?.toString?.().trim() || "Medium",
    }))
    .filter((item: any) => item.title && item.suggestion)
    .map((item: any) => ({
      ...item,
      impact: ["High", "Medium", "Low"].includes(item.impact) ? item.impact : "Medium",
    }));

  return normalized.length ? normalized.slice(0, 6) : fallback;
};

const normalizeExtractedSectionValue = (value: any) => {
  const raw = value?.toString().trim();
  if (!raw) return "";
  const match = raw.match(/section[\s:-]*([a-z0-9]+)/i) || raw.match(/^([a-z]+\d+)$/i);
  return (match?.[1] || raw).toUpperCase();
};

const normalizeExtractedSpecializationValue = (value: any) => {
  const raw = value?.toString().trim();
  if (!raw) return "";
  const explicitMatch = raw.match(/(?:specialization|branch)[\s:-]*([a-z0-9&/ -]+)/i);
  if (explicitMatch?.[1]) {
    return normalizeScheduleSpecializationValue(explicitMatch[1]) || "";
  }

  const singleToken = raw.match(/^(aott|emct|dt|mlt|cvt|opt|rit|rt)$/i);
  if (singleToken?.[1]) {
    return normalizeScheduleSpecializationValue(singleToken[1]) || "";
  }

  const bscHeaderMatch = raw.match(/\bb\.?\s*sc\b[\s:-]*([a-z0-9&/ -]+?)\s+(?:i|ii|iii|iv|v|vi|vii|viii|\d+(?:st|nd|rd|th)?)\s+semester\b/i);
  if (bscHeaderMatch?.[1]) {
    return normalizeScheduleSpecializationValue(bscHeaderMatch[1]) || "";
  }

  return normalizeScheduleSpecializationValue(raw) || "";
};

const normalizeExtractedProgramValue = (value: any) => {
  const raw = value?.toString().trim();
  if (!raw) return "";
  const directMatch = raw.match(/\b(b\.?\s*sc|bpt|b\.?\s*pharm|b\.?\s*tech|m\.?\s*tech)\b/i);
  if (directMatch?.[1]) {
    return normalizeScheduleProgramValue(directMatch[1]) || "";
  }
  return normalizeScheduleProgramValue(raw) || "";
};

const normalizeExtractedRoomValue = (value: any) => {
  const raw = value?.toString().trim();
  if (!raw) return "";
  const directMatch =
    raw.match(/(?:room|r)\s*\.?\s*no\.?\s*[:\-]?\s*([a-z0-9-]+)/i) ||
    raw.match(/\b([a-z]?\d{3,4}[a-z]?)\b/i);
  return directMatch?.[1]?.toUpperCase() || raw;
};

const mergeExtractedSchedulesWithHeaderRooms = (schedules: any[], sectionRoomMaps: any[]) => {
  if (!Array.isArray(schedules) || schedules.length === 0) return [];

  const fallbackBySection = new Map<string, { room: string; semester: any; department: any; program: any; year_of_study: any; specialization: any }>();
  const fallbackBySpecialization = new Map<string, { room: string; semester: any; department: any; program: any; year_of_study: any; specialization: any }>();
  for (const item of Array.isArray(sectionRoomMaps) ? sectionRoomMaps : []) {
    const section = normalizeExtractedSectionValue(item?.section);
    const room = normalizeExtractedRoomValue(item?.room);
    const semester = item?.semester || null;
    const department = item?.department || null;
    const program = normalizeExtractedProgramValue(item?.program || item?.program_context || item?.title || item?.header) || null;
    const year_of_study = normalizeYearOfStudyKey(item?.year_of_study || item?.year) || null;
    const specialization = normalizeExtractedSpecializationValue(item?.specialization || item?.branch || item?.title || item?.header) || null;
    if (section && (room || semester || department || program || year_of_study || specialization) && !fallbackBySection.has(section)) {
      fallbackBySection.set(section, { room, semester, department, program, year_of_study, specialization });
    }
    if (specialization && (room || semester || department || program || year_of_study) && !fallbackBySpecialization.has(specialization)) {
      fallbackBySpecialization.set(specialization, { room, semester, department, program, year_of_study, specialization });
    }
  }

  const singleFallback = Array.isArray(sectionRoomMaps) && sectionRoomMaps.length === 1
    ? (() => {
        const item = sectionRoomMaps[0];
        return {
          room: normalizeExtractedRoomValue(item?.room),
          semester: item?.semester || null,
          department: item?.department || null,
          program: normalizeExtractedProgramValue(item?.program || item?.program_context || item?.title || item?.header) || null,
          year_of_study: normalizeYearOfStudyKey(item?.year_of_study || item?.year) || null,
          specialization: normalizeExtractedSpecializationValue(item?.specialization || item?.branch || item?.title || item?.header) || null,
        };
      })()
    : null;

  return schedules.map(schedule => {
    const normalizedSection = normalizeExtractedSectionValue(schedule?.section);
    const normalizedProgram = normalizeExtractedProgramValue(schedule?.program || schedule?.program_context || schedule?.header) || null;
    const normalizedSpecialization = normalizeExtractedSpecializationValue(schedule?.specialization || schedule?.branch || schedule?.program_context || schedule?.header) || null;
    const explicitRoom = normalizeExtractedRoomValue(schedule?.room);
    const inheritedDefaults =
      (normalizedSection ? fallbackBySection.get(normalizedSection) : null) ||
      (normalizedSpecialization ? fallbackBySpecialization.get(normalizedSpecialization) : null) ||
      singleFallback;
    const inheritedRoom = inheritedDefaults?.room || "";
    const inheritedYear = inheritedDefaults?.year_of_study || "";
    const scheduleYear = normalizeYearOfStudyKey(schedule?.year_of_study || schedule?.year);
    const derivedYearFromSemester = (() => {
      const semesterNumber = parseSemesterNumber(schedule?.semester || inheritedDefaults?.semester);
      return semesterNumber ? Math.ceil(semesterNumber / 2).toString() : "";
    })();
    return {
      ...schedule,
      section: normalizedSection || schedule?.section || null,
      department: schedule?.department || inheritedDefaults?.department || null,
      program: normalizedProgram || inheritedDefaults?.program || null,
      specialization: normalizedSpecialization || inheritedDefaults?.specialization || null,
      semester: schedule?.semester || inheritedDefaults?.semester || null,
      year_of_study: scheduleYear || inheritedYear || derivedYearFromSemester || null,
      room: explicitRoom || inheritedRoom || schedule?.room || null,
    };
  });
};

// --- AUTH ROUTES ---

const getUserSessionPayload = async (user: any) => {
  const schoolContext = await buildUserSchoolContext(user);
  const context = await buildUserDepartmentContext(user);
  return {
    id: user.id,
    email: user.email,
    role: normalizeRoleLabel(user.role),
    name: user.full_name,
    school: schoolContext.primarySchoolName || user.school,
    primary_school_id: schoolContext.primarySchoolId,
    primary_school: schoolContext.primarySchoolName,
    assigned_school_ids: schoolContext.assignedSchoolIds,
    assigned_schools: schoolContext.assignedSchoolNames,
    school_assignments: schoolContext.assignments.map((assignment: any) => ({
      id: assignment.id,
      school_id: assignment.school_id,
      school_name: assignment.school_name,
      school_code: assignment.school_code,
      is_primary: Number(assignment.is_primary) === 1,
      valid_from: assignment.valid_from || null,
      valid_until: assignment.valid_until || null,
      status: assignment.status || "Active",
    })),
    department: context.primaryDepartmentName || user.department || null,
    primary_department_id: context.primaryDepartmentId,
    primary_department: context.primaryDepartmentName,
    assigned_department_ids: context.assignedDepartmentIds,
    assigned_departments: context.assignedDepartmentNames,
    department_assignments: context.assignments.map((assignment: any) => ({
      id: assignment.id,
      department_id: assignment.department_id,
      department_name: assignment.department_name,
      department_code: assignment.department_code,
      school_id: assignment.school_id,
      is_primary: Number(assignment.is_primary) === 1,
      valid_from: assignment.valid_from || null,
      valid_until: assignment.valid_until || null,
      status: assignment.status || "Active",
    })),
    designation: user.designation,
    responsibilities: user.responsibilities,
    access_limits: user.access_limits,
    access_type: user.access_type,
    access_scope: user.access_scope,
    access_paths: user.access_paths,
    dashboard_view_mode: isExecutiveViewRole(user.role)
      ? (normalizeDashboardViewMode(user.dashboard_view_mode) || "Visual")
      : null,
    force_password_change: !!user.force_password_change
  };
};

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user: any = await db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const sessionUser = await getUserSessionPayload(user);
    const token = createAuthToken(sessionUser);
    res.cookie("token", token, getAuthSessionCookieOptions());
    res.json({ user: sessionUser, token });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("token", getAuthCookieOptions());
  res.json({ success: true });
});

app.get("/api/auth/me", async (req, res) => {
  const user = await resolveSessionFromRequest(req);
  if (!user) {
    res.clearCookie("token", getAuthCookieOptions());
    return res.status(401).json({ error: "Not logged in" });
  }
  const token = createAuthToken(user);
  res.cookie("token", token, getAuthSessionCookieOptions());
  res.json({ user, token });
});

app.put("/api/auth/preferences/dashboard-view", authenticate, async (req: any, res) => {
  try {
    const normalizedRole = normalizeRoleLabel(req.user?.role);
    if (!isExecutiveViewRole(normalizedRole)) {
      return res.status(403).json({ error: "Dashboard view preferences are only available for executive dashboards." });
    }

    const dashboardViewMode = normalizeDashboardViewMode(req.body?.dashboard_view_mode);
    if (!dashboardViewMode) {
      return res.status(400).json({ error: "A valid dashboard view mode is required." });
    }

    await db.prepare("UPDATE users SET dashboard_view_mode = ? WHERE id = ?").run(dashboardViewMode, req.user.id);
    const updatedUser: any = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
    const sessionUser = await getUserSessionPayload(updatedUser);
    const token = createAuthToken(sessionUser);
    res.cookie("token", token, getAuthSessionCookieOptions());
    res.json({ user: sessionUser });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/ai/dashboard-insight", authenticate, async (req, res) => {
  try {
    const safeStats = req.body?.stats && typeof req.body.stats === "object" ? req.body.stats : {};
    const safeSchoolReports = Array.isArray(req.body?.schoolReports) ? req.body.schoolReports : [];
    const fallbackInsight = composeDashboardInsightFallback(safeStats, safeSchoolReports);

    if (!GEMINI_API_KEY) {
      return res.json({ insight: fallbackInsight, source: "fallback" });
    }

    try {
      const rankedSchools = safeSchoolReports
        .filter((school: any) => school?.name)
        .sort((a: any, b: any) => (Number(b?.avgUtilization) || 0) - (Number(a?.avgUtilization) || 0))
        .slice(0, 3)
        .map((school: any) => `${school.name}: ${Number(school?.avgUtilization) || 0}%`)
        .join(", ");

      const prompt = `You are a campus operations assistant.
Generate one concise admin insight sentence (maximum 55 words) using this live context.
Top school utilization: ${rankedSchools || "No school data"}.
Available rooms now: ${Number(safeStats?.availableNow) || 0}.
Scheduled rooms today: ${Number(safeStats?.scheduledRooms) || 0}.
Scheduled rooms right now: ${Number(safeStats?.activeScheduledRooms) || 0}.
Pending bookings: ${Number(safeStats?.pendingBookings) || 0}.
Equipment issues: ${Number(safeStats?.equipmentIssues) || 0}.
Keep it factual and actionable. Do not use markdown, bullets, or emojis.`;

      const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [{ parts: [{ text: prompt }] }],
      });

      const generatedText = (await getAIResponseText(response))
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^["'`]|["'`]$/g, "");

      if (!generatedText) {
        return res.json({ insight: fallbackInsight, source: "fallback" });
      }

      return res.json({ insight: generatedText, source: "ai" });
    } catch (aiErr: any) {
      console.error("Dashboard AI insight fallback:", aiErr?.message || aiErr);
      return res.json({ insight: fallbackInsight, source: "fallback" });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/ai/digital-twin-optimization", authenticate, async (req, res) => {
  try {
    const summary = req.body?.summary && typeof req.body.summary === "object" ? req.body.summary : {};
    const fallback = composeDigitalTwinOptimizationFallback(summary);

    if (!GEMINI_API_KEY) {
      return res.json(fallback);
    }

    try {
      const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
      const prompt = `You are a campus infrastructure optimization assistant.
Analyze the following digital twin summary and return only JSON with these keys:
- recommendations (array of concise actionable strings)
- futureForecast (string)
- efficiencyScore (number 0-100)
- simulationImpact (string)

Context summary JSON:
${JSON.stringify(summary)}

Rules:
- Keep recommendations specific and operational.
- Mention maintenance and scheduling distribution when relevant.
- Do not include markdown or explanation outside JSON.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [{ parts: [{ text: prompt }] }],
        config: { responseMimeType: "application/json" },
      });

      const parsed = parseAIJsonResponse(await getAIResponseText(response));
      return res.json(normalizeDigitalTwinOptimizationResponse(parsed, fallback));
    } catch (aiErr: any) {
      console.error("Digital twin optimization fallback:", aiErr?.message || aiErr);
      return res.json(fallback);
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/ai/utilization-optimization", authenticate, async (req, res) => {
  try {
    const snapshot = Array.isArray(req.body?.snapshot) ? req.body.snapshot : [];
    const fallbackSuggestions = composeUtilizationOptimizationFallback(snapshot);

    if (!GEMINI_API_KEY) {
      return res.json({ suggestions: fallbackSuggestions, source: "fallback" });
    }

    try {
      const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
      const prompt = `You are a campus infrastructure optimization assistant.
Analyze the underutilized room snapshot below and return only JSON.

Required JSON format:
{
  "suggestions": [
    { "title": "...", "suggestion": "...", "impact": "High|Medium|Low" }
  ]
}

Rules:
- Provide 3 to 5 specific suggestions.
- Focus on timetable balancing, sharing strategy, and actionable utilization improvements.
- Keep each suggestion concise and operational.
- Do not include markdown or explanation outside JSON.

Snapshot:
${JSON.stringify(snapshot)}`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [{ parts: [{ text: prompt }] }],
        config: { responseMimeType: "application/json" },
      });

      const raw = await getAIResponseText(response);
      const parsed = parseAIJsonResponse(raw);
      const suggestions = normalizeUtilizationOptimizationResponse(parsed, fallbackSuggestions);
      return res.json({ suggestions, source: "ai" });
    } catch (aiErr: any) {
      console.error("Utilization AI fallback:", aiErr?.message || aiErr);
      return res.json({ suggestions: fallbackSuggestions, source: "fallback" });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to generate utilization optimization suggestions." });
  }
});

app.post("/api/performance/module-load", authenticate, async (req, res) => {
  try {
    const moduleName = req.body?.module?.toString().trim() || "";
    const phase = req.body?.phase?.toString().trim() || "default";
    const durationMs = Number(req.body?.durationMs);
    const itemCount = Number(req.body?.itemCount || 0);

    if (!moduleName) {
      return res.status(400).json({ error: "Module name is required." });
    }
    if (!Number.isFinite(durationMs) || durationMs < 0) {
      return res.status(400).json({ error: "Duration must be a valid non-negative number." });
    }

    moduleLoadTelemetry.push({
      module: moduleName,
      phase,
      durationMs: Math.round(durationMs),
      itemCount: Number.isFinite(itemCount) ? Math.max(0, Math.round(itemCount)) : 0,
      createdAt: new Date().toISOString(),
      userRole: (req as any).user?.role || "",
    });
    if (moduleLoadTelemetry.length > MAX_MODULE_LOAD_TELEMETRY) {
      moduleLoadTelemetry.splice(0, moduleLoadTelemetry.length - MAX_MODULE_LOAD_TELEMETRY);
    }

    return res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/performance/module-load", authenticate, async (_req, res) => {
  try {
    const grouped = new Map<string, { module: string; phase: string; samples: number; avgDurationMs: number; maxDurationMs: number; lastDurationMs: number; avgItemCount: number; lastSeenAt: string }>();
    moduleLoadTelemetry.forEach((record) => {
      const key = `${record.module}::${record.phase}`;
      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, {
          module: record.module,
          phase: record.phase,
          samples: 1,
          avgDurationMs: record.durationMs,
          maxDurationMs: record.durationMs,
          lastDurationMs: record.durationMs,
          avgItemCount: record.itemCount,
          lastSeenAt: record.createdAt,
        });
        return;
      }
      const nextSamples = existing.samples + 1;
      existing.avgDurationMs = Math.round(((existing.avgDurationMs * existing.samples) + record.durationMs) / nextSamples);
      existing.avgItemCount = Math.round(((existing.avgItemCount * existing.samples) + record.itemCount) / nextSamples);
      existing.maxDurationMs = Math.max(existing.maxDurationMs, record.durationMs);
      existing.lastDurationMs = record.durationMs;
      existing.samples = nextSamples;
      existing.lastSeenAt = record.createdAt;
    });

    res.json({
      summary: Array.from(grouped.values()).sort((left, right) => right.avgDurationMs - left.avgDurationMs),
      recent: moduleLoadTelemetry.slice(-50).reverse(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/ai/extract-timetable", authenticate, async (req, res) => {
  try {
    if (!GEMINI_API_KEY) {
      return res.status(500).json({ error: "Gemini API key is missing. Set GEMINI_API_KEY on the backend." });
    }

    const { data, mimeType, fileName } = req.body || {};
    if (!data || !mimeType) {
      return res.status(400).json({ error: "File data and mime type are required." });
    }

    const base64Data = data.toString().includes(",")
      ? data.toString().split(",").pop()
      : data.toString();
    const parts: any[] = [];

    if (mimeType === "application/pdf") {
      parts.push({
        inlineData: {
          data: base64Data,
          mimeType,
        },
      });
    } else if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const buffer = Buffer.from(base64Data, "base64");
      const result = await mammoth.extractRawText({ buffer });
      parts.push({ text: `Extracted text from ${fileName || "DOCX document"}:\n\n${result.value}` });
    } else {
      return res.status(400).json({ error: "Unsupported file type. Please upload a PDF or DOCX file." });
    }

    parts.push({ text: `Extract all timetable entries from this document.
The document contains multiple sections (A1, A2, etc.).
Extract info for ALL sections.

Return a single JSON object with exactly these keys:
- sectionRoomMaps: array of objects with fields:
  - section
  - room
  - program
  - year_of_study
  - semester
  - department
- schedules: array of objects with fields:
  - department (e.g., "Computer Science and Engineering")
  - program (e.g., "B.Sc", "BPT", "B.Tech")
  - section (e.g., "A1", "A2", "A10" from headers like SECTION-A1)
  - year_of_study (Roman or numeric year if available, e.g., "II", "2", "IV Year")
  - semester (prefer the exact semester if available, e.g., "IV", "6", or "VI Semester"; use Odd/Even only if the file truly provides no exact semester)
  - course_code (if available, else null)
  - course_name (the subject name, e.g., "Computer Networks")
  - faculty (the teacher's name)
  - room (the room number, e.g., "322")
  - day_of_week (Full name: Monday, Tuesday, etc.)
  - start_time (24h format HH:mm, e.g., "09:00")
  - end_time (24h format HH:mm, e.g., "09:55")
  - student_count (estimate or null)

Ensure sectionRoomMaps captures the default Room No and academic context from the header of each section timetable.
Ensure you capture the Section mentioned in the header of each timetable and repeat it for every extracted row from that section.
Also capture the Program from the timetable heading, such as B.Sc or BPT, and repeat it for every extracted row in that timetable even when Section is blank.
Also capture any Specialization / Branch from the timetable heading, such as AOTT, CVT, OPT, or BPT, and repeat it for every extracted row in that branch timetable even when Section is blank.
For normal theory slots, use the section header Room No as the room.
Only use a different room when that specific slot explicitly overrides it with text like (R.No.610) or Room No: 610 inside the timetable grid.
Only extract actual class sessions.
Ignore labels and non-course cells such as "Reading Period", "Reading Periods", "Period", "Periods", "Break", "Lunch", "Tea Break", "Library", section titles, room headings, and plain time-slot labels.
The course_name must always be the real subject title.
If a slot has multiple subjects or is a lab, create separate entries if needed or one entry with combined info.

Example response:
{
  "sectionRoomMaps": [{"section":"A4","program":"B.Sc","specialization":"CVT","room":"331","year_of_study":"II","semester":"IV Semester","department":"Computer Science and Engineering"}],
  "schedules": [{"department":"Computer Science and Engineering","program":"B.Sc","specialization":"CVT","section":"A4","year_of_study":"II","semester":"IV Semester","course_code":"22ME101703M","course_name":"Management Science","faculty":"MOOC","room":"331","day_of_week":"Monday","start_time":"09:00","end_time":"09:55","student_count":null}]
}` });

    const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ parts }],
      config: { responseMimeType: "application/json" },
    });
    const extractedPayload = parseAIJsonResponse(await getAIResponseText(response));
    const schedules = Array.isArray(extractedPayload)
      ? extractedPayload
      : Array.isArray(extractedPayload?.schedules)
        ? extractedPayload.schedules
        : [];
    const sectionRoomMaps = Array.isArray(extractedPayload?.sectionRoomMaps)
      ? extractedPayload.sectionRoomMaps
      : Array.isArray(extractedPayload?.section_room_maps)
        ? extractedPayload.section_room_maps
        : [];
    const enrichedSchedules = mergeExtractedSchedulesWithHeaderRooms(
      schedules,
      sectionRoomMaps,
    );
    res.json({ schedules: enrichedSchedules });
  } catch (err: any) {
    const errorMessage = err?.message || "";
    const leakedKey = /reported as leaked|leaked/i.test(errorMessage);
    const invalidKey = /API key not valid|API_KEY_INVALID|Invalid API Key|PERMISSION_DENIED/i.test(errorMessage);
    res.status(500).json({
      error: leakedKey
        ? "The configured Gemini API key was reported as leaked and cannot be used. Create a new key in Google AI Studio, set it as GEMINI_API_KEY in .env, remove the old VITE_GEMINI_API_KEY value, and restart the server."
        : invalidKey
          ? "Gemini rejected the configured API key. Set a valid GEMINI_API_KEY on the backend and restart the server."
          : errorMessage || "Failed to extract timetable.",
    });
  }
});

app.get("/api/notifications", authenticate, async (req: any, res) => {
  try {
    await refreshTemporaryRoomAllocationStatuses();
    const notifications = await getNotificationsForUser(req.user);
    res.json(notifications);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/notifications/read-all", authenticate, async (req: any, res) => {
  try {
    await markAllNotificationsRead(req.user, req.body?.notificationIds);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/auth/forgot-password", (req, res) => {
  res.status(403).json({ error: "Password reset is handled by an Administrator or Master Admin." });
});

app.post("/api/auth/reset-password", (req, res) => {
  res.status(403).json({ error: "Password reset is handled by an Administrator or Master Admin." });
});

app.post("/api/auth/change-password", authenticate, async (req: any, res) => {
  try {
    const { password } = req.body;
    if (!password || password.toString().trim().length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters." });
    }

    const hashedPassword = bcrypt.hashSync(password.toString(), 10);
    await db.prepare("UPDATE users SET password = ?, force_password_change = 0 WHERE id = ?").run(hashedPassword, req.user.id);
    const user: any = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
    const sessionUser = await getUserSessionPayload(user);
    const token = createAuthToken(sessionUser);
    res.cookie("token", token, getAuthSessionCookieOptions());
    res.json({ user: sessionUser });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Password recovery is intentionally restricted to an Administrator or Master Admin. The admin
// supplies a one-time temporary password; the account holder must replace it
// immediately after the next successful sign-in.
app.post("/api/users/:id/reset-password", authenticate, async (req: any, res) => {
  try {
    if (!['Administrator', 'Master Admin'].includes(normalizeRoleLabel(req.user?.role))) {
      return res.status(403).json({ error: "Only an Administrator or Master Admin can reset user passwords." });
    }

    const temporaryPassword = req.body?.password?.toString().trim() || "";
    if (temporaryPassword.length < 8) {
      return res.status(400).json({ error: "Temporary password must be at least 8 characters." });
    }

    const targetUser = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id) as any;
    if (!targetUser) {
      return res.status(404).json({ error: "User not found." });
    }

    const hashedPassword = bcrypt.hashSync(temporaryPassword, 10);
    await db.prepare("UPDATE users SET password = ?, force_password_change = 1 WHERE id = ?")
      .run(hashedPassword, targetUser.id);
    bustServerCache("users");

    res.json({
      id: targetUser.id,
      full_name: targetUser.full_name,
      email: targetUser.email,
      force_password_change: true,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Unable to reset the password." });
  }
});

// A university official and an application user are deliberately separate
// records: many officials do not require a login.  This helper creates (or
// safely links) the official record for an existing user so an administrator
// never has to enter the person's identity details twice.
app.post("/api/users/:id/create-official-record", authenticate, async (req: any, res) => {
  try {
    if (!isAdminRole(req.user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can create or link Official Directory records from users." });
    }

    const targetUser = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id) as any;
    if (!targetUser) {
      return res.status(404).json({ error: "User not found." });
    }

    const alreadyLinked = await db.prepare("SELECT * FROM officials WHERE linked_user_id = ?").get(targetUser.id) as any;
    if (alreadyLinked) {
      return res.json({ action: "already-linked", official: alreadyLinked });
    }

    const identityMatches = await db.prepare(`
      SELECT * FROM officials
      WHERE (employee_id IS NOT NULL AND employee_id <> '' AND employee_id = ?)
         OR (email IS NOT NULL AND email <> '' AND LOWER(email) = LOWER(?))
    `).all(targetUser.employee_id || "", targetUser.email || "") as any[];
    const matchingOfficials = identityMatches.filter((official, index, items) =>
      items.findIndex(item => item.id === official.id) === index
    );

    if (matchingOfficials.length > 1) {
      return res.status(409).json({
        error: "More than one Official Directory record matches this user's employee ID or email. Resolve the duplicate official records before linking this user.",
      });
    }

    let official: any;
    let action: "created" | "linked";
    if (matchingOfficials.length === 1) {
      official = matchingOfficials[0];
      if (official.linked_user_id && Number(official.linked_user_id) !== Number(targetUser.id)) {
        return res.status(409).json({ error: "The matching Official Directory record is already linked to another user." });
      }
      await db.prepare("UPDATE officials SET linked_user_id = ? WHERE id = ?").run(targetUser.id, official.id);
      official = await db.prepare("SELECT * FROM officials WHERE id = ?").get(official.id);
      action = "linked";
    } else {
      const result = await db.prepare(`
        INSERT INTO officials (full_name, employee_id, email, linked_user_id, status, remarks)
        VALUES (?, ?, ?, ?, 'Active', ?)
      `).run(
        targetUser.full_name?.toString().trim() || targetUser.email,
        targetUser.employee_id?.toString().trim() || null,
        targetUser.email?.toString().trim() || null,
        targetUser.id,
        "Created from User Management; identity linked to the application account.",
      );
      official = await db.prepare("SELECT * FROM officials WHERE id = ?").get(result.lastInsertRowid);
      action = "created";
    }

    bustServerCache("officials");
    bustServerCache("users");
    res.status(action === "created" ? 201 : 200).json({ action, official });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Unable to create or link the Official Directory record." });
  }
});

// --- CRUD ROUTES ---

const duplicateRules: Record<string, Array<{ fields: string[]; label: string }>> = {
  faculties: [
    { fields: ["faculty_code"], label: "Faculty Code" },
    { fields: ["employee_id"], label: "Employee ID" },
    { fields: ["display_name"], label: "Display Name" },
  ],
  users: [
    { fields: ["employee_id"], label: "Employee ID" },
    { fields: ["email"], label: "Email" },
  ],
  campuses: [
    { fields: ["campus_id"], label: "Campus ID" },
    { fields: ["name"], label: "Campus name" },
  ],
  buildings: [
    { fields: ["building_id"], label: "Building ID" },
    { fields: ["campus_id", "name"], label: "Building name in this campus" },
  ],
  blocks: [
    { fields: ["block_id"], label: "Block ID" },
    { fields: ["building_id", "name"], label: "Block name in this building" },
  ],
  floors: [
    { fields: ["floor_id"], label: "Floor ID" },
    { fields: ["block_id", "floor_number"], label: "Floor number in this block" },
  ],
  rooms: [
    { fields: ["room_id"], label: "Room ID" },
    { fields: ["room_number"], label: "Room number" },
  ],
  cameras: [
    { fields: ["camera_code"], label: "Camera Code" },
    { fields: ["room_id", "camera_name"], label: "Camera name in this room" },
  ],
  schools: [
    { fields: ["school_id"], label: "School ID" },
    { fields: ["name"], label: "School name" },
  ],
  departments: [
    { fields: ["department_id"], label: "Department ID" },
    { fields: ["school_id", "name"], label: "Department name in this school" },
  ],
  department_allocations: [
    { fields: ["room_id", "department_id", "semester", "academic_calendar_id"], label: "Room allocation for this department, semester, and academic calendar" },
  ],
  hod_room_allocations: [
    { fields: ["room_id", "hod_user_id", "semester", "academic_calendar_id"], label: "Room allocation for this HOD, semester, and academic calendar" },
  ],
  academic_calendars: [
    { fields: ["calendar_id"], label: "Calendar ID" },
    { fields: ["department_id", "program", "batch", "specialization", "year_of_study", "semester", "event_type", "title", "start_date", "end_date"], label: "Academic calendar period" },
  ],
  timing_profiles: [
    { fields: ["profile_id"], label: "Timing Profile ID" },
    { fields: ["department_id", "program", "specialization", "academic_year", "year_of_study", "semester", "section", "slot_pattern"], label: "Timing profile context" },
  ],
  batch_room_allocations: [
    { fields: ["allocation_id"], label: "Allocation ID" },
    { fields: ["room_id", "department_id", "program", "batch", "specialization", "year_of_study", "semester", "start_date", "end_date"], label: "Batch room allocation period" },
  ],
  equipment: [
    { fields: ["equipment_id"], label: "Equipment ID" },
    { fields: ["room_id", "name"], label: "Equipment name in this room" },
  ],
  schedules: [
    { fields: ["schedule_id"], label: "Schedule ID" },
    { fields: ["room_id", "program", "specialization", "section", "day_of_week", "start_time", "end_time"], label: "Schedule slot for this room, program, branch, and section" },
  ],
  bookings: [
    { fields: ["request_id"], label: "Request ID" },
  ],
  maintenance: [
    { fields: ["maintenance_id"], label: "Maintenance ID" },
  ],
};

const normalizeDuplicateValue = (value: any) =>
  typeof value === "string" ? value.trim().toLowerCase() : value;

const normalizeSimpleTextField = (value: any) => value?.toString().trim() || "";

const normalizeOptionalProfileFileField = (value: any) => {
  const normalized = normalizeSimpleTextField(value);
  return ["-", "--", "na", "n/a", "none", "null", "not found"].includes(normalized.toLowerCase())
    ? ""
    : normalized;
};

const normalizeProfileFileUrlPath = (value: any) => {
  const normalized = normalizeOptionalProfileFileField(value).replace(/\\/g, "/");
  if (!normalized) return "";
  if (/^(https?:|data:|blob:)/i.test(normalized)) return normalized;
  const withoutLeadingSlash = normalized.replace(/^\/+/, "");
  if (withoutLeadingSlash.startsWith("uploads/")) return `/${withoutLeadingSlash}`;
  if (withoutLeadingSlash.startsWith("faculty-cv/") || withoutLeadingSlash.startsWith("faculty-photos/")) {
    return `/uploads/${withoutLeadingSlash}`;
  }
  return normalized.startsWith("/") ? normalized : `/${withoutLeadingSlash}`;
};

const localUploadPathExists = async (urlPath: string) => {
  const normalizedPath = normalizeProfileFileUrlPath(urlPath);
  if (!normalizedPath.startsWith("/uploads/")) return true;
  const relativeUploadPath = normalizedPath.replace(/^\/uploads\/+/, "");
  const resolvedPath = path.resolve(uploadsRoot, relativeUploadPath);
  if (!resolvedPath.startsWith(path.resolve(uploadsRoot))) return false;
  try {
    const stat = await fs.promises.stat(resolvedPath);
    return stat.isFile();
  } catch {
    return false;
  }
};

type CameraStreamState = {
  process: ChildProcessWithoutNullStreams;
  directory: string;
  playlistPath: string;
  startedAt: number;
  exitedAt: number | null;
  exitCode: number | null;
  exitSignal: NodeJS.Signals | null;
  lastError: string;
};

const activeCameraStreams = new Map<string, CameraStreamState>();
const recentCameraStreamErrors = new Map<string, string>();
const CAMERA_STREAM_STALE_AFTER_MS = 15000;
const CAMERA_STREAM_READY_SEGMENT_COUNT = 2;

let ffmpegAvailability: Promise<boolean> | null = null;

const getBundledFfmpegPath = () =>
  path.join(projectRoot, "tools", "ffmpeg", "bin", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");

const getFfmpegPath = () => {
  const configuredPath = process.env.FFMPEG_PATH?.toString().trim() || "";
  const bundledPath = getBundledFfmpegPath();
  if (configuredPath) {
    if (!path.isAbsolute(configuredPath) || fs.existsSync(configuredPath)) return configuredPath;
    if (fs.existsSync(bundledPath)) return bundledPath;
    return configuredPath;
  }
  if (fs.existsSync(bundledPath)) return bundledPath;
  return "ffmpeg";
};

const checkFfmpegAvailable = () => {
  if (!ffmpegAvailability) {
    ffmpegAvailability = new Promise<boolean>((resolve) => {
      const probe = spawn(getFfmpegPath(), ["-version"]);
      probe.once("error", () => resolve(false));
      probe.once("exit", (code) => resolve(code === 0));
    });
  }
  return ffmpegAvailability;
};

const sanitizeCameraStreamSessionKey = (value: any) => {
  const normalized = value?.toString().trim().replace(/[^a-zA-Z0-9_-]/g, "-") || "camera";
  return normalized.slice(0, 80);
};

const decodeURIComponentSafely = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const encodeRtspUserInfo = (streamUrl: any) => {
  const raw = streamUrl?.toString().trim() || "";
  const prefixMatch = raw.match(/^rtsp:\/\//i);
  if (!prefixMatch) return raw;
  const prefix = prefixMatch[0];
  const rest = raw.slice(prefix.length);
  const pathIndex = rest.search(/[/?#]/);
  const authority = pathIndex >= 0 ? rest.slice(0, pathIndex) : rest;
  const suffix = pathIndex >= 0 ? rest.slice(pathIndex) : "";
  const atIndex = authority.lastIndexOf("@");
  if (atIndex <= 0) return raw;
  const userInfo = authority.slice(0, atIndex);
  const host = authority.slice(atIndex + 1);
  const colonIndex = userInfo.indexOf(":");
  const encodedUserInfo = colonIndex >= 0
    ? `${encodeURIComponent(decodeURIComponentSafely(userInfo.slice(0, colonIndex)))}:${encodeURIComponent(decodeURIComponentSafely(userInfo.slice(colonIndex + 1)))}`
    : encodeURIComponent(decodeURIComponentSafely(userInfo));
  return `${prefix}${encodedUserInfo}@${host}${suffix}`;
};

const normalizeHikvisionRtspChannelPath = (streamUrl: any, channel: any, stream: any) => {
  const encodedUrl = encodeRtspUserInfo(streamUrl);
  const channelNumber = parseInt(channel?.toString().trim() || "", 10);
  const streamNumber = parseInt(stream?.toString().trim() || "", 10);
  if (!encodedUrl || !Number.isFinite(channelNumber) || channelNumber <= 0 || !Number.isFinite(streamNumber) || streamNumber <= 0) {
    return encodedUrl;
  }
  const expectedPathChannel = `${channelNumber}${streamNumber.toString().padStart(2, "0")}`;
  return encodedUrl.replace(/(\/Streaming\/Channels\/)(\d+)(?=\/|\?|#|$)/i, (_match, prefix) => `${prefix}${expectedPathChannel}`);
};

const normalizeCameraPayload = (payload: any) => {
  const nextPayload = { ...(payload || {}) };
  nextPayload.stream_url = normalizeHikvisionRtspChannelPath(
    nextPayload.stream_url,
    nextPayload.channel_number,
    nextPayload.stream_number,
  );
  return nextPayload;
};

const parseRtspEndpoint = (streamUrl: any) => {
  const raw = streamUrl?.toString().trim() || "";
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol.toLowerCase() !== "rtsp:") return null;
    const port = parseInt(parsed.port || "554", 10);
    if (!parsed.hostname || !Number.isFinite(port) || port <= 0) return null;
    return { host: parsed.hostname, port };
  } catch {
    return null;
  }
};

const isPrivateIpv4Address = (host: string) => {
  const parts = host.split(".").map(part => parseInt(part, 10));
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [first, second] = parts;
  return first === 10
    || first === 127
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168)
    || (first === 169 && second === 254);
};

const waitForTcpConnection = (host: string, port: number, timeoutMs = 5000) =>
  new Promise<{ reachable: boolean; error: string }>((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (reachable: boolean, error = "") => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ reachable, error });
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false, `Connection timed out after ${Math.round(timeoutMs / 1000)} seconds.`));
    socket.once("error", (err: any) => finish(false, err?.message || "Connection failed."));
    socket.connect(port, host);
  });

const maskSensitiveStreamUrl = (value: any) => value?.toString().replace(/:\/\/([^:@/]+):([^@/]+)@/g, "://$1:****@") || "";

const stopCameraStreamProcess = (cameraId: any) => {
  const key = sanitizeCameraStreamSessionKey(cameraId);
  const active = activeCameraStreams.get(key);
  if (!active) return false;
  activeCameraStreams.delete(key);
  if (!active.process.killed) {
    active.process.kill("SIGTERM");
  }
  return true;
};

const rememberCameraStreamError = (key: string, message: any) => {
  const sanitized = maskSensitiveStreamUrl(message?.toString?.() || "").trim();
  if (sanitized) recentCameraStreamErrors.set(key, sanitized.slice(-1200));
};

const getCameraStreamHealth = async (key: string, active: CameraStreamState | undefined) => {
  let playlistExists = false;
  let playlistUpdatedAt: number | null = null;
  let latestSegmentUpdatedAt: number | null = null;
  let segmentCount = 0;

  if (active) {
    try {
      const playlistStat = await fs.promises.stat(active.playlistPath);
      playlistExists = playlistStat.isFile();
      playlistUpdatedAt = playlistStat.mtimeMs;
    } catch {
      playlistExists = false;
    }

    try {
      const entries = await fs.promises.readdir(active.directory, { withFileTypes: true });
      const segmentStats = await Promise.all(
        entries
          .filter(entry => entry.isFile() && /\.ts$/i.test(entry.name))
          .map(async (entry) => {
            try {
              const stat = await fs.promises.stat(path.join(active.directory, entry.name));
              return stat.mtimeMs;
            } catch {
              return 0;
            }
          }),
      );
      const validSegmentStats = segmentStats.filter(Boolean);
      segmentCount = validSegmentStats.length;
      latestSegmentUpdatedAt = validSegmentStats.length ? Math.max(...validSegmentStats) : null;
    } catch {
      segmentCount = 0;
    }
  }

  const running = !!active && active.exitCode === null && active.exitSignal === null && !active.process.killed;
  const lastUpdateAt = Math.max(playlistUpdatedAt || 0, latestSegmentUpdatedAt || 0) || null;
  const playlistReady = playlistExists && segmentCount >= CAMERA_STREAM_READY_SEGMENT_COUNT;
  const stale = !!active && playlistReady && running && !!lastUpdateAt && Date.now() - lastUpdateAt > CAMERA_STREAM_STALE_AFTER_MS;
  const lastError = active?.lastError || recentCameraStreamErrors.get(key) || "";
  const exitMessage = !active
    ? (lastError || "Live stream process is not running. Start preview again.")
    : active.exitedAt
      ? (lastError || `FFmpeg stopped. Exit code: ${active.exitCode ?? "-"}, signal: ${active.exitSignal ?? "-"}.`)
      : "";
  const staleMessage = stale
    ? "Live stream stopped updating. The camera or NVR dropped the RTSP feed; start preview again."
    : "";

  return {
    active: !!active,
    running,
    startedAt: active?.startedAt || null,
    exitedAt: active?.exitedAt || null,
    exitCode: active?.exitCode ?? null,
    exitSignal: active?.exitSignal || null,
    playlistExists,
    playlistReady,
    playlistUrl: playlistReady ? `/api/camera-streams/${key}/index.m3u8` : "",
    playlistUpdatedAt,
    latestSegmentUpdatedAt,
    segmentCount,
    stale,
    lastError: staleMessage || exitMessage || lastError,
  };
};

const normalizeOptionalNumberField = (value: any) => {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const normalizeFacultyPayload = (payload: any) => {
  const nextPayload = { ...(payload || {}) };
  const textFields = [
    "faculty_code",
    "full_name",
    "display_name",
    "employee_id",
    "designation",
    "joining_designation",
    "employment_type",
    "faculty_status",
    "school",
    "department",
    "official_email",
    "phone_number",
    "office_room_cabin",
    "date_of_joining",
    "experience_display",
    "highest_qualification",
    "qualification_institution",
    "year_of_qualification",
    "specialization",
    "subjects_expertise",
    "research_interests",
    "profile_summary",
    "orcid_id",
    "orcid_url",
    "scopus_author_id",
    "scopus_url",
    "web_of_science_researcherid",
    "web_of_science_url",
    "metrics_last_updated_on",
    "cv_file_name",
    "cv_file_url_path",
    "cv_upload_date",
    "cv_version",
    "cv_file_size",
    "faculty_photo_url_path",
  ];
  for (const field of textFields) {
    if (field in nextPayload) nextPayload[field] = normalizeSimpleTextField(nextPayload[field]);
  }
  for (const field of ["cv_file_name", "cv_upload_date", "cv_file_size"]) {
    if (field in nextPayload) nextPayload[field] = normalizeOptionalProfileFileField(nextPayload[field]);
  }
  for (const field of ["cv_file_url_path", "faculty_photo_url_path"]) {
    if (field in nextPayload) nextPayload[field] = normalizeProfileFileUrlPath(nextPayload[field]);
  }
  const numberFields = [
    "teaching_experience_years",
    "research_experience_years",
    "industry_experience_years",
    "total_experience_years",
    "publications_count_snapshot",
    "citations_count_snapshot",
    "h_index_snapshot",
    "projects_count_snapshot",
    "patents_count_snapshot",
    "phd_guided_count_snapshot",
  ];
  for (const field of numberFields) {
    if (field in nextPayload) nextPayload[field] = normalizeOptionalNumberField(nextPayload[field]);
  }
  return nextPayload;
};

const validateFacultyRecord = (record: any) => {
  if (!normalizeSimpleTextField(record?.faculty_code)) throw new Error("Faculty Code is required.");
  if (!normalizeSimpleTextField(record?.full_name)) throw new Error("Full Name is required.");
  if (!normalizeSimpleTextField(record?.display_name)) throw new Error("Display Name is required.");
  if (!normalizeSimpleTextField(record?.designation)) throw new Error("Designation is required.");
  if (!normalizeSimpleTextField(record?.school)) throw new Error("School is required.");
  if (!normalizeSimpleTextField(record?.department)) throw new Error("Department is required.");
  if (!normalizeSimpleTextField(record?.faculty_status)) throw new Error("Faculty Status is required.");
};

const validateTableSpecificPayload = (tableName: string, record: any) => {
  if (tableName === "buildings" && record?.booking_policy != null && !["standard", "inventory_only"].includes(record.booking_policy)) {
    throw new Error("Invalid building booking policy.");
  }
  if (tableName === "faculties") {
    validateFacultyRecord(record);
  }
};

const idsEqual = (left: any, right: any) =>
  left !== undefined && left !== null && right !== undefined && right !== null && left.toString() === right.toString();

const normalizeReferenceLookupValue = (value: any) =>
  value === undefined || value === null ? "" : value.toString().trim();

const resolveReferenceRecordId = async ({
  targetTable,
  rawValue,
  codeField,
  labelFields = [],
  scope = [],
  entityLabel,
  preferredIdentifierLabel,
}: {
  targetTable: string;
  rawValue: any;
  codeField: string;
  labelFields?: string[];
  scope?: Array<{ field: string; value: any }>;
  entityLabel: string;
  preferredIdentifierLabel: string;
}) => {
  const normalizedValue = normalizeReferenceLookupValue(rawValue);
  if (!normalizedValue) return rawValue;

  const records = await db.prepare(`SELECT * FROM ${targetTable}`).all() as any[];
  const scopedRecords = records.filter((record: any) =>
    scope.every(({ field, value }) => {
      const scopedValue = normalizeReferenceLookupValue(value);
      return !scopedValue || idsEqual(record?.[field], scopedValue);
    })
  );
  const candidates = scopedRecords.length > 0 ? scopedRecords : records;
  const normalizedLookup = normalizeDuplicateValue(normalizedValue);
  const matches = candidates.filter((record: any) => {
    if (idsEqual(record?.id, normalizedValue)) return true;
    if (normalizeDuplicateValue(record?.[codeField]) === normalizedLookup) return true;
    return labelFields.some((field) => normalizeDuplicateValue(record?.[field]) === normalizedLookup);
  });

  if (matches.length === 1) {
    return matches[0].id;
  }

  if (matches.length > 1) {
    throw new Error(`Multiple ${entityLabel} records match "${normalizedValue}". Use the ${preferredIdentifierLabel} or numeric ID.`);
  }

  throw new Error(`Please select a valid ${entityLabel}.`);
};

const normalizeHierarchyReferencePayload = async (tableName: string, payload: any) => {
  const nextPayload = { ...(payload || {}) };
  let resolvedCampusId = nextPayload.campus_id;
  let resolvedBuildingId = nextPayload.building_id;
  let resolvedBlockId = nextPayload.block_id;

  if (["buildings", "blocks"].includes(tableName) && nextPayload.campus_id !== undefined && nextPayload.campus_id !== null && nextPayload.campus_id !== "") {
    resolvedCampusId = await resolveReferenceRecordId({
      targetTable: "campuses",
      rawValue: nextPayload.campus_id,
      codeField: "campus_id",
      labelFields: ["name"],
      entityLabel: "campus",
      preferredIdentifierLabel: "Campus ID",
    });
    if (tableName === "buildings") {
      nextPayload.campus_id = resolvedCampusId;
    }
  }

  if (["blocks", "floors", "rooms"].includes(tableName) && nextPayload.building_id !== undefined && nextPayload.building_id !== null && nextPayload.building_id !== "") {
    resolvedBuildingId = await resolveReferenceRecordId({
      targetTable: "buildings",
      rawValue: nextPayload.building_id,
      codeField: "building_id",
      labelFields: ["name"],
      scope: [{ field: "campus_id", value: resolvedCampusId }],
      entityLabel: "building",
      preferredIdentifierLabel: "Building ID",
    });
    if (tableName === "blocks") {
      nextPayload.building_id = resolvedBuildingId;
    }
  }

  if (["floors", "rooms"].includes(tableName) && nextPayload.block_id !== undefined && nextPayload.block_id !== null && nextPayload.block_id !== "") {
    resolvedBlockId = await resolveReferenceRecordId({
      targetTable: "blocks",
      rawValue: nextPayload.block_id,
      codeField: "block_id",
      labelFields: ["name"],
      scope: [{ field: "building_id", value: resolvedBuildingId }],
      entityLabel: "block",
      preferredIdentifierLabel: "Block ID",
    });
    if (tableName === "floors") {
      nextPayload.block_id = resolvedBlockId;
    }
  }

  if (tableName === "rooms" && nextPayload.floor_id !== undefined && nextPayload.floor_id !== null && nextPayload.floor_id !== "") {
    nextPayload.floor_id = await resolveReferenceRecordId({
      targetTable: "floors",
      rawValue: nextPayload.floor_id,
      codeField: "floor_id",
      scope: [{ field: "block_id", value: resolvedBlockId }],
      entityLabel: "floor",
      preferredIdentifierLabel: "Floor ID",
    });
  }

  if (tableName === "blocks") {
    delete nextPayload.campus_id;
  }
  if (tableName === "floors") {
    delete nextPayload.building_id;
    delete nextPayload.campus_id;
  }
  if (tableName === "rooms") {
    delete nextPayload.building_id;
    delete nextPayload.block_id;
    delete nextPayload.campus_id;
  }

  return nextPayload;
};

const NUMERIC_DUPLICATE_COMPARE_FIELDS = new Set([
  "buildings.campus_id",
  "blocks.building_id",
  "floors.block_id",
  "departments.school_id",
  "department_allocations.school_id",
  "department_allocations.department_id",
  "department_allocations.room_id",
  "department_allocations.hod_user_id",
  "hod_room_allocations.school_id",
  "hod_room_allocations.hod_user_id",
  "hod_room_allocations.room_id",
  "timing_profiles.school_id",
  "timing_profiles.department_id",
  "academic_calendars.school_id",
  "academic_calendars.department_id",
  "academic_calendars.timing_profile_id",
  "batch_room_allocations.academic_calendar_id",
  "batch_room_allocations.school_id",
  "batch_room_allocations.department_id",
  "batch_room_allocations.room_id",
  "equipment.room_id",
  "schedules.department_id",
  "schedules.room_id",
  "bookings.department_id",
  "bookings.room_id",
  "maintenance.room_id",
]);

const shouldUseCaseInsensitiveTextComparison = (tableName: string, fieldName: string, value: any) => {
  if (NUMERIC_DUPLICATE_COMPARE_FIELDS.has(`${tableName}.${fieldName}`)) return false;
  if (typeof value !== "string") return false;
  const normalizedField = fieldName.toLowerCase();
  if (normalizedField === "date" || normalizedField.endsWith("_date")) return false;
  return true;
};

const getScheduleIdentityVariants = (schedule: any) => {
  const day = normalizeDuplicateValue(schedule?.day_of_week)?.toString() || "";
  const start = normalizeDuplicateValue(schedule?.start_time)?.toString() || "";
  const end = normalizeDuplicateValue(schedule?.end_time)?.toString() || "";
  const program = normalizeDuplicateValue(normalizeScheduleProgramValue(schedule?.program))?.toString() || "";
  const specialization = normalizeDuplicateValue(normalizeScheduleSpecializationValue(schedule?.specialization))?.toString() || "";
  const section = normalizeDuplicateValue(schedule?.section)?.toString() || "";
  const variants: string[] = [];

  if (schedule?.room_id !== undefined && schedule?.room_id !== null && schedule.room_id !== "") {
    variants.push(`room|${schedule.room_id.toString()}|${program}|${specialization}|${section}|${day}|${start}|${end}`);
  }

  const normalizedRoomLabel = normalizeDuplicateValue(schedule?.room_label)?.toString() || "";
  if (normalizedRoomLabel) {
    variants.push(`label|${normalizedRoomLabel}|${program}|${specialization}|${section}|${day}|${start}|${end}`);
  }

  if (variants.length === 0) {
    const scheduleId = normalizeDuplicateValue(schedule?.schedule_id)?.toString() || "";
    if (scheduleId) variants.push(`schedule|${scheduleId}`);
  }

  return variants;
};

const schedulesConflict = (left: any, right: any) => {
  const leftVariants = getScheduleIdentityVariants(left);
  const rightVariants = new Set(getScheduleIdentityVariants(right));
  return leftVariants.some(variant => rightVariants.has(variant));
};

const deduplicateSchedules = (rows: any[]) => {
  const seen = new Set<string>();
  const kept: any[] = [];
  const duplicates: any[] = [];
  const prioritizedRows = [...rows].sort((a, b) => {
    const score = (row: any) =>
      (row?.room_id ? 4 : 0) +
      (row?.room_label ? 2 : 0) +
      (row?.course_name ? 1 : 0) +
      (row?.faculty ? 1 : 0);
    const scoreDiff = score(b) - score(a);
    if (scoreDiff !== 0) return scoreDiff;
    return Number(a?.id || 0) - Number(b?.id || 0);
  });

  for (const row of prioritizedRows) {
    const variants = getScheduleIdentityVariants(row);
    const hasConflict = variants.some(variant => seen.has(variant));
    if (hasConflict) {
      duplicates.push(row);
      continue;
    }

    variants.forEach(variant => seen.add(variant));
    kept.push(row);
  }

  kept.sort((a, b) => Number(a?.id || 0) - Number(b?.id || 0));
  duplicates.sort((a, b) => Number(a?.id || 0) - Number(b?.id || 0));
  return { kept, duplicates };
};

const cleanupDuplicateSchedules = async () => {
  const scheduleRows = await db.prepare("SELECT * FROM schedules").all() as any[];
  const { duplicates } = deduplicateSchedules(scheduleRows);

  for (const duplicate of duplicates) {
    await db.prepare("DELETE FROM schedules WHERE id = ?").run(duplicate.id);
  }

  if (duplicates.length > 0) {
    console.log(`Removed ${duplicates.length} duplicate schedule record(s).`);
  }
};

const checkDuplicateRecord = async (tableName: string, data: any, excludeId?: string | number) => {
  const rules = duplicateRules[tableName] || [];

  for (const rule of rules) {
    if (rule.fields.some(field => data[field] == null || data[field] === "")) continue;

    const whereClause = rule.fields
      .map(field => shouldUseCaseInsensitiveTextComparison(tableName, field, data[field]) ? `LOWER(TRIM(${field})) = ?` : `${field} = ?`)
      .join(" AND ");
    const values = rule.fields.map(field =>
      shouldUseCaseInsensitiveTextComparison(tableName, field, data[field]) ? normalizeDuplicateValue(data[field]) : data[field]
    );
    const query = `SELECT id FROM ${tableName} WHERE ${whereClause}${excludeId ? " AND id != ?" : ""}`;
    const existing = await db.prepare(query).get(...values, ...(excludeId ? [excludeId] : []));

    if (existing) {
      return `${rule.label} already exists. Duplicate records are not allowed.`;
    }
  }

  if (tableName === "schedules" && data?.day_of_week && data?.start_time && data?.end_time) {
    const candidates = await db.prepare(`
      SELECT id, schedule_id, program, room_id, room_label, specialization, section, day_of_week, start_time, end_time
      FROM schedules
      WHERE LOWER(TRIM(day_of_week)) = ?
      AND LOWER(TRIM(start_time)) = ?
      AND LOWER(TRIM(end_time)) = ?
      ${excludeId ? "AND id != ?" : ""}
    `).all(
      normalizeDuplicateValue(data.day_of_week),
      normalizeDuplicateValue(data.start_time),
      normalizeDuplicateValue(data.end_time),
      ...(excludeId ? [excludeId] : [])
    ) as any[];

    const conflictingSchedule = candidates.find(candidate => schedulesConflict(candidate, data));
    if (conflictingSchedule) {
      return "Schedule slot for this room, program, branch, and section already exists. Duplicate records are not allowed.";
    }
  }

  if (tableName === "rooms") {
    const candidateTokens = Array.from(new Set([
      normalizeDuplicateValue(data.room_number),
      ...getRoomAliasTokens(data.room_aliases),
    ].filter(Boolean)));

    if (candidateTokens.length > 0) {
      const roomCandidates = await db.prepare(`SELECT id, room_number, room_aliases FROM rooms ${excludeId ? "WHERE id != ?" : ""}`).all(
        ...(excludeId ? [excludeId] : [])
      ) as any[];

      const conflictingRoom = roomCandidates.find(room => {
        const existingTokens = new Set([
          normalizeDuplicateValue(room.room_number),
          ...getRoomAliasTokens(room.room_aliases),
        ].filter(Boolean));
        return candidateTokens.some(token => existingTokens.has(token));
      });

      if (conflictingRoom) {
        return "Room number or alias already exists. Shared venue labels must be unique across Room Management.";
      }
    }
  }

  return null;
};

const BULK_IMPORT_SUPPORTED_TABLES = new Set([
  "faculties",
  "users",
  "officials",
  "custom_roles",
  "campuses",
  "buildings",
  "blocks",
  "floors",
  "rooms",
  "cameras",
  "schools",
  "departments",
  "department_allocations",
  "hod_room_allocations",
  "timing_profiles",
  "academic_calendars",
  "batch_room_allocations",
  "equipment",
  "schedules",
  "maintenance",
]);

const hasImportMatchValue = (value: any) => value !== undefined && value !== null && value !== "";

const normalizeImportMatchValue = (value: any) =>
  value?.toString().trim().toLowerCase().replace(/\s+/g, " ") || "";

const FACULTY_NAME_PREFIXES = new Set(["dr", "prof", "professor", "mr", "mrs", "ms", "miss", "sri", "smt"]);

const getFacultyNameTokens = (value: any) =>
  normalizeImportMatchValue(value)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map(token => token.trim())
    .filter(token => token && !FACULTY_NAME_PREFIXES.has(token));

const valuesContextuallyMatch = (left: any, right: any) => {
  const leftValue = normalizeImportMatchValue(left);
  const rightValue = normalizeImportMatchValue(right);
  return !!leftValue && !!rightValue && (leftValue === rightValue || leftValue.includes(rightValue) || rightValue.includes(leftValue));
};

const facultyMatchesAcademicContext = (faculty: any, schedule: any) =>
  valuesContextuallyMatch(faculty?.department, schedule?.department_name || schedule?.department) ||
  valuesContextuallyMatch(faculty?.school, schedule?.school_name || schedule?.school);

const facultyNamesLooselyMatch = (scheduleName: any, faculty: any) => {
  const scheduleStrongTokens = getFacultyNameTokens(scheduleName).filter(token => token.length > 1);
  if (scheduleStrongTokens.length === 0) return false;
  return [faculty?.display_name, faculty?.full_name].filter(Boolean).some((facultyName) => {
    const facultyStrongTokens = getFacultyNameTokens(facultyName).filter(token => token.length > 1);
    if (facultyStrongTokens.length === 0) return false;
    const overlap = scheduleStrongTokens.filter(token => facultyStrongTokens.includes(token));
    if (overlap.length === 0) return false;
    if (scheduleStrongTokens.length === 1) return true;
    return scheduleStrongTokens.every(token => facultyStrongTokens.includes(token));
  });
};

const resolveFacultyProfileFromSchedule = (schedule: any, faculties: any[]) => {
  const exactIdentifiers = [
    schedule?.faculty_code,
    schedule?.faculty_display_name,
    schedule?.faculty_full_name,
    schedule?.faculty,
  ].map(normalizeImportMatchValue).filter(Boolean);
  const exactMatches = faculties.filter((faculty: any) => [
    faculty?.faculty_code,
    faculty?.display_name,
    faculty?.full_name,
  ].some(value => exactIdentifiers.includes(normalizeImportMatchValue(value))));
  if (exactMatches.length === 1) return exactMatches[0];
  const contextualExactMatches = exactMatches.filter((faculty: any) => facultyMatchesAcademicContext(faculty, schedule));
  if (contextualExactMatches.length === 1) return contextualExactMatches[0];

  const candidateNames = [schedule?.faculty_display_name, schedule?.faculty_full_name, schedule?.faculty].filter(Boolean);
  const fuzzyMatches = faculties.filter((faculty: any) =>
    candidateNames.some(name => facultyNamesLooselyMatch(name, faculty))
  );
  if (fuzzyMatches.length === 1) return fuzzyMatches[0];
  const contextualFuzzyMatches = fuzzyMatches.filter((faculty: any) => facultyMatchesAcademicContext(faculty, schedule));
  return contextualFuzzyMatches.length === 1 ? contextualFuzzyMatches[0] : null;
};

const sanitizeUploadFileName = (fileName: any, fallback = "file") => {
  const extension = path.extname(fileName?.toString?.() || "").toLowerCase();
  const baseName = path.basename(fileName?.toString?.() || fallback, extension)
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || fallback;
  return `${baseName}${extension}`;
};

const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(kilobytes >= 100 ? 0 : 1)} KB`;
  const megabytes = kilobytes / 1024;
  return `${megabytes.toFixed(megabytes >= 100 ? 0 : 2)} MB`;
};

const SERVER_PAGINATION_TABLES = new Set([
  "rooms",
  "academic_calendars",
  "batch_room_allocations",
  "hod_room_allocations",
  "department_allocations",
  "schedules",
  "functional_categories",
  "personnel_designations",
  "designation_category_mappings",
]);

const compareServerSortValues = (left: any, right: any) => {
  const leftValue = left == null ? "" : left.toString();
  const rightValue = right == null ? "" : right.toString();
  return leftValue.localeCompare(rightValue, undefined, { numeric: true, sensitivity: "base" });
};

const scheduleDayOrder = new Map([
  ["monday", 0],
  ["tuesday", 1],
  ["wednesday", 2],
  ["thursday", 3],
  ["friday", 4],
  ["saturday", 5],
  ["sunday", 6],
]);

const parseScheduleTimeToMinutes = (value: any) => {
  const raw = value?.toString().trim() || "";
  if (!raw.includes(":")) return Number.MAX_SAFE_INTEGER;
  const [hour, minute] = raw.split(":").map(Number);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return Number.MAX_SAFE_INTEGER;
  return (hour * 60) + minute;
};

const toRomanNumeral = (value: number) => {
  const numerals = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  return numerals[value] || value.toString();
};

const getYearNumberFromAcademicContext = (yearOfStudy: any, semester: any) => {
  const yearKey = normalizeYearOfStudyKey(yearOfStudy);
  if (yearKey) {
    const parsedYear = parseInt(yearKey, 10);
    if (Number.isFinite(parsedYear)) return parsedYear;
  }
  const semesterNumber = parseSemesterNumber(semester);
  return semesterNumber ? Math.ceil(semesterNumber / 2) : null;
};

const getYearDisplayLabel = (yearOfStudy: any, semester: any) => {
  const yearNumber = getYearNumberFromAcademicContext(yearOfStudy, semester);
  return yearNumber ? `${toRomanNumeral(yearNumber)} Year` : "-";
};

const findMatchingImportRecord = (records: any[], payload: any, uniqueFieldGroups: string[][]) => {
  for (const fields of Array.isArray(uniqueFieldGroups) ? uniqueFieldGroups : []) {
    if (!Array.isArray(fields) || fields.some(field => !hasImportMatchValue(payload?.[field]))) continue;

    const existing = records.find(record =>
      fields.every(field =>
        hasImportMatchValue(record?.[field]) &&
        normalizeImportMatchValue(record[field]) === normalizeImportMatchValue(payload[field])
      )
    );

    if (existing) return existing;
  }

  return null;
};

const findDuplicateRecordInCollection = (
  tableName: string,
  records: any[],
  data: any,
  excludeId?: string | number,
) => {
  const rules = duplicateRules[tableName] || [];

  for (const rule of rules) {
    if (rule.fields.some(field => data[field] == null || data[field] === "")) continue;

    const existing = (Array.isArray(records) ? records : []).find(record => {
      if (excludeId && idsEqual(record?.id, excludeId)) return false;
      return rule.fields.every(field => {
        if (record?.[field] == null || record[field] === "") return false;
        return shouldUseCaseInsensitiveTextComparison(tableName, field, data[field])
          ? normalizeDuplicateValue(record[field]) === normalizeDuplicateValue(data[field])
          : record[field] === data[field];
      });
    });

    if (existing) {
      return `${rule.label} already exists. Duplicate records are not allowed.`;
    }
  }

  if (tableName === "schedules" && data?.day_of_week && data?.start_time && data?.end_time) {
    const candidates = (Array.isArray(records) ? records : []).filter(candidate => {
      if (excludeId && idsEqual(candidate?.id, excludeId)) return false;
      return normalizeDuplicateValue(candidate?.day_of_week) === normalizeDuplicateValue(data.day_of_week) &&
        normalizeDuplicateValue(candidate?.start_time) === normalizeDuplicateValue(data.start_time) &&
        normalizeDuplicateValue(candidate?.end_time) === normalizeDuplicateValue(data.end_time);
    });

    const conflictingSchedule = candidates.find(candidate => schedulesConflict(candidate, data));
    if (conflictingSchedule) {
      return "Schedule slot for this room, program, branch, and section already exists. Duplicate records are not allowed.";
    }
  }

  if (tableName === "rooms") {
    const candidateTokens = Array.from(new Set([
      normalizeDuplicateValue(data.room_number),
      ...getRoomAliasTokens(data.room_aliases),
    ].filter(Boolean)));

    if (candidateTokens.length > 0) {
      const conflictingRoom = (Array.isArray(records) ? records : []).find(room => {
        if (excludeId && idsEqual(room?.id, excludeId)) return false;
        const existingTokens = new Set([
          normalizeDuplicateValue(room.room_number),
          ...getRoomAliasTokens(room.room_aliases),
        ].filter(Boolean));
        return candidateTokens.some(token => existingTokens.has(token));
      });

      if (conflictingRoom) {
        return "Room number or alias already exists. Shared venue labels must be unique across Room Management.";
      }
    }
  }

  return null;
};

const normalizeBulkImportPayload = async (
  tableName: string,
  payload: any,
  existingItem?: any,
  context?: BulkImportContext,
  database: DatabaseClient = db,
) => {
  let nextPayload = { ...(payload || {}) };

  if (tableName === "users") {
    if (existingItem && !nextPayload.password) delete nextPayload.password;
    if (!existingItem && !nextPayload.password) {
      throw new Error("A unique temporary password is required when creating a user.");
    }
    if (nextPayload.password && nextPayload.password.toString().trim().length < 8) {
      throw new Error("Password / Admin Reset must contain at least 8 characters.");
    }
    if (nextPayload.password) nextPayload.force_password_change = 1;
    nextPayload = await normalizeUserPayload(nextPayload, existingItem);
  }
  if (tableName === "faculties") {
    nextPayload = normalizeFacultyPayload(existingItem ? { ...existingItem, ...nextPayload } : nextPayload);
  }

  if (tableName === "rooms") {
    nextPayload = normalizeRoomPayload(nextPayload);
  }
  if (tableName === "cameras") {
    nextPayload = normalizeCameraPayload(nextPayload);
  }
  if (tableName === "academic_calendars") {
    nextPayload = await normalizeAcademicCalendarPayload(existingItem ? { ...existingItem, ...nextPayload } : nextPayload);
  }
  if (tableName === "timing_profiles") {
    nextPayload = await normalizeTimingProfilePayload(
      existingItem ? { ...existingItem, ...nextPayload } : nextPayload,
      context?.referenceByKey,
      database,
    );
  }
  if (tableName === "batch_room_allocations") {
    nextPayload = await normalizeBatchRoomAllocationPayload(existingItem ? { ...existingItem, ...nextPayload } : nextPayload);
  }
  if (tableName === "department_allocations" || tableName === "hod_room_allocations") {
    nextPayload = await normalizeAcademicRoomAllocationPayload(tableName, existingItem ? { ...existingItem, ...nextPayload } : nextPayload);
  }
  if (tableName === "schedules") {
    nextPayload = normalizeSchedulePayload(existingItem ? { ...existingItem, ...nextPayload } : nextPayload);
  }

  nextPayload = await normalizeHierarchyReferencePayload(tableName, nextPayload);

  return nextPayload;
};

const validateBulkImportPayload = async (tableName: string, payload: any, existingItem?: any, context?: BulkImportContext) => {
  const nextRecord = existingItem ? { ...existingItem, ...payload } : payload;
  validateTableSpecificPayload(tableName, nextRecord);
  const duplicateError = context?.records
    ? findDuplicateRecordInCollection(tableName, context.records, nextRecord, existingItem?.id)
    : await checkDuplicateRecord(tableName, nextRecord, existingItem?.id);
  if (duplicateError) throw new Error(duplicateError);

  if (tableName === "rooms") {
    const parentRoom = context?.records ? findRecordById(context.records, nextRecord.parent_room_id) : null;
    const hierarchyError = context?.records && nextRecord?.parent_room_id
      ? (
          existingItem && nextRecord.parent_room_id?.toString() === existingItem.id?.toString()
            ? "A room cannot be inside itself."
            : !parentRoom
              ? "Please select a valid parent room."
              : parentRoom.floor_id?.toString() !== nextRecord.floor_id?.toString()
                ? "The parent room must be on the same floor."
                : null
        )
      : await validateRoomHierarchy(nextRecord, existingItem?.id);
    if (hierarchyError) throw new Error(hierarchyError);
    const restroomValidationError = await getRestroomValidationError(nextRecord);
    if (restroomValidationError) throw new Error(restroomValidationError);
  }

  if (tableName === "department_allocations") {
    const room = await db.prepare("SELECT room_number, capacity, room_type, is_bookable FROM rooms WHERE id = ?").get(nextRecord.room_id) as any;
    if (!room) throw new Error("Please select a valid room.");
    const bookableError = await getBookableRoomError(nextRecord.room_id, context);
    if (bookableError) throw new Error(bookableError);
    if (nextRecord.mapping_mode !== "Common School Resource") {
      const hodPoolError = await getSchoolHodRoomPoolError(nextRecord.room_id, nextRecord.school_id, nextRecord.semester);
      if (hodPoolError) throw new Error(hodPoolError);
    }
    if ((parseInt(nextRecord.capacity, 10) || 0) > room.capacity) {
      throw new Error(`Room ${room.room_number} capacity is ${room.capacity}, but required capacity is ${nextRecord.capacity}.`);
    }
    payload.room_type = room.room_type;
  }

  if (tableName === "hod_room_allocations") {
    const room = await db.prepare("SELECT room_number, capacity, room_type, is_bookable FROM rooms WHERE id = ?").get(nextRecord.room_id) as any;
    if (!room) throw new Error("Please select a valid room.");
    const hodUser = await db.prepare("SELECT id, role FROM users WHERE id = ?").get(nextRecord.hod_user_id) as any;
    if (!hodUser || normalizeRoleLabel(hodUser.role) !== "HOD") {
      throw new Error("Please select a valid HOD user.");
    }
    const bookableError = await getBookableRoomError(nextRecord.room_id, context);
    if (bookableError) throw new Error(bookableError);
    payload.room_type = room.room_type;
    payload.capacity = room.capacity;
  }

  if (tableName === "batch_room_allocations") {
    const bookableError = await getBookableRoomError(nextRecord.room_id, context);
    if (bookableError) throw new Error(bookableError);
    const departmentAllocationError = await getDepartmentAllocationLinkError(nextRecord.room_id, nextRecord.department_id, nextRecord.semester, context, nextRecord.academic_calendar_id);
    if (departmentAllocationError) throw new Error(departmentAllocationError);
    const overlapError = await getBatchAllocationOverlapError(
      nextRecord,
      existingItem?.id,
      context?.tableName === "batch_room_allocations" ? context.records : undefined,
    );
    if (overlapError) throw new Error(overlapError);
  }

  if (tableName === "schedules") {
    const bookableError = await getBookableRoomError(nextRecord.room_id, context);
    if (bookableError) throw new Error(bookableError);
    const temporaryAllocationConflict = await getTemporaryAllocationScheduleConflict(
      nextRecord.room_id,
      nextRecord.day_of_week,
      nextRecord.start_time,
      nextRecord.end_time,
    );
    if (temporaryAllocationConflict) throw new Error("This room has an overlapping temporary allocation for one or more matching schedule slots.");
    payload.schedule_code = await assignScheduleCode(payload, existingItem?.id, existingItem, context);
  }
};

const persistBulkImportRecord = async (tableName: string, payload: any, existingItem?: any, context?: BulkImportContext) => {
  const normalizedPayload = await normalizeBulkImportPayload(tableName, payload, existingItem, context);
  await validateBulkImportPayload(tableName, normalizedPayload, existingItem, context);

  const fields = Object.keys(normalizedPayload);
  if (fields.length === 0) {
    throw new Error("Import payload is empty.");
  }

  if (existingItem?.id) {
    const setClause = fields.map(field => `${field} = ?`).join(", ");
    const values = [...Object.values(normalizedPayload), existingItem.id];
    if (tableName === "users" && normalizedPayload.password) {
      const passwordIndex = fields.indexOf("password");
      values[passwordIndex] = bcrypt.hashSync(normalizedPayload.password, 10);
    }
    await db.prepare(`UPDATE ${tableName} SET ${setClause} WHERE id = ?`).run(...values);
    return { ...existingItem, ...normalizedPayload, id: existingItem.id, __importAction: "updated" as const };
  }

  const placeholders = fields.map(() => "?").join(", ");
  const values = [...Object.values(normalizedPayload)];
  if (tableName === "users" && normalizedPayload.password) {
    const passwordIndex = fields.indexOf("password");
    values[passwordIndex] = bcrypt.hashSync(normalizedPayload.password, 10);
  }
  const info = await db.prepare(`INSERT INTO ${tableName} (${fields.join(", ")}) VALUES (${placeholders})`).run(...values);
  return { id: info.lastInsertRowid, ...normalizedPayload, __importAction: "created" as const };
};

await cleanupDuplicateSchedules();
await syncAcademicAllocationLifecycles();
await syncBatchAllocationStatuses();
lastBatchSyncAt = Date.now();

const isPastDateTime = (date: any, time: string) => {
  const normalizedDate = date instanceof Date
    ? date.toISOString().slice(0, 10)
    : date?.toString().trim().includes("T")
      ? date.toString().trim().slice(0, 10)
      : date?.toString().trim();
  return isPastCampusWindow(normalizedDate, time, getCampusDateTimeParts());
};

const timesOverlap = (
  existingStart?: string | null,
  existingEnd?: string | null,
  selectedStart?: string | null,
  selectedEnd?: string | null,
) => {
  if (!existingStart || !existingEnd || !selectedStart || !selectedEnd) return false;
  return existingStart < selectedEnd && existingEnd > selectedStart;
};

const isBookableAvailabilityRoom = (room: any) => {
  if (!room) return false;
  if (room.is_bookable === 0) return false;
  const roomType = normalizeRoomTypeValue(room.room_type);
  if (isNonCapacityRoomType(roomType)) return false;
  const usageCategory = normalizeUsageCategoryValue(room.usage_category, roomType);
  return BOOKABLE_ROOM_TYPE_VALUES.includes(roomType) || BOOKABLE_USAGE_CATEGORY_VALUES.includes(usageCategory || "");
};

const LIVE_AVAILABILITY_EXCLUDED_ROOM_TYPES = new Set([
  "Restroom",
  "Store",
  "Records Room",
  "Utility",
  "Server Room",
  "Electrical Room",
  "Maintenance Room",
]);

const LIVE_AVAILABILITY_EXCLUDED_USAGE_CATEGORIES = new Set([
  "Restroom",
  "Storage",
  "Utility",
]);

const isLiveAvailabilityVisibleRoom = (room: any) => {
  if (!room) return false;
  const roomType = normalizeRoomTypeValue(room.room_type);
  const usageCategory = normalizeUsageCategoryValue(room.usage_category, roomType);
  if (LIVE_AVAILABILITY_EXCLUDED_ROOM_TYPES.has(roomType)) return false;
  if (LIVE_AVAILABILITY_EXCLUDED_USAGE_CATEGORIES.has(usageCategory || "")) return false;
  return true;
};

const LIVE_AVAILABILITY_ROOM_TYPE_GROUPS: Record<string, string[]> = {
  Classroom: [
    "Classroom",
    "Smart Classroom",
    "Lecture Hall",
    "Tutorial Room",
    "Multipurpose Classroom",
    "Multipurpose Lecture Hall",
  ],
  Lab: [
    "Lab",
    "Computer Lab",
    "Research Lab",
    "Language Lab",
    "Workshop",
    "Studio",
    "Classroom Lab",
    "Multipurpose Lab",
  ],
  "Seminar Hall": ["Seminar Hall"],
  Auditorium: ["Auditorium"],
  "Mini Auditorium": ["Mini Auditorium"],
  "Meeting Room": ["Meeting Room", "Conference Room", "Board Room"],
};

const matchesLiveAvailabilityRoomTypeFilter = (room: any, filterValue: string) => {
  const normalizedFilter = normalizeRoomTypeValue(filterValue);
  if (!normalizedFilter) return true;
  const normalizedRoomType = normalizeRoomTypeValue(room?.room_type);
  if (!normalizedRoomType) return false;
  if (normalizedFilter === "Other") {
    const groupedRoomTypes = new Set(Object.values(LIVE_AVAILABILITY_ROOM_TYPE_GROUPS).flat());
    return !groupedRoomTypes.has(normalizedRoomType);
  }
  const allowedRoomTypes = LIVE_AVAILABILITY_ROOM_TYPE_GROUPS[normalizedFilter];
  if (allowedRoomTypes) return allowedRoomTypes.includes(normalizedRoomType);
  return normalizedRoomType === normalizedFilter;
};

const getSharedAvailabilitySnapshot = async ({
  date,
  startTime,
  endTime,
  campusId = "",
  buildingId = "",
  blockId = "",
  floorId = "",
  departmentId = "",
  roomType = "",
  minCapacity = 0,
  equipmentFilter = "",
  includeMaintenanceRooms = true,
  markRecommendedStatus = false,
  visibilityScope = "bookable",
  allowedRoomIds = null,
  restrictedLiveView = false,
  slotRangeStart = "08:00",
  slotRangeEnd = "17:00",
}: {
  date: string;
  startTime: string;
  endTime: string;
  campusId?: string;
  buildingId?: string;
  blockId?: string;
  floorId?: string;
  departmentId?: string;
  roomType?: string;
  minCapacity?: number;
  equipmentFilter?: string;
  includeMaintenanceRooms?: boolean;
  markRecommendedStatus?: boolean;
  visibilityScope?: "bookable" | "live";
  allowedRoomIds?: Set<string> | null;
  restrictedLiveView?: boolean;
  slotRangeStart?: string;
  slotRangeEnd?: string;
}) => {
  await ensureBookingColumnsReady();
  await ensureTemporaryRoomAllocationsTable();
  await refreshTemporaryRoomAllocationStatuses();
  const [
    allRoomsRaw,
    roomsRaw,
    departments,
    departmentAllocations,
    batchAllocations,
    equipment,
    maintenance,
    approvedBookings,
    pendingBookings,
    temporaryAllocations,
    chancellorBuildingIds,
  ] = await Promise.all([
    db.prepare(`
      SELECT
        id,
        room_type,
        usage_category
      FROM rooms
    `).all() as Promise<any[]>,
    db.prepare(`
      SELECT
        r.*,
        f.floor_number,
        b.id as block_id,
        b.name as block_name,
        bld.id as building_id,
        bld.name as building_name,
        bld.booking_policy as building_booking_policy,
        c.id as campus_id,
        c.name as campus_name
      FROM rooms r
      JOIN floors f ON r.floor_id = f.id
      JOIN blocks b ON f.block_id = b.id
      JOIN buildings bld ON b.building_id = bld.id
      JOIN campuses c ON bld.campus_id = c.id
    `).all() as Promise<any[]>,
    db.prepare("SELECT id, name FROM departments").all() as Promise<any[]>,
    db.prepare(`
      SELECT da.id, da.room_id, da.department_id, da.semester, d.name as department_name
      FROM department_allocations da
      JOIN departments d ON da.department_id = d.id
      ORDER BY da.id DESC
    `).all() as Promise<any[]>,
    db.prepare(`
      SELECT bra.id, bra.room_id, bra.department_id, bra.program, bra.batch, bra.specialization, bra.academic_year, bra.year_of_study, bra.semester, d.name as department_name
      FROM batch_room_allocations bra
      JOIN departments d ON bra.department_id = d.id
      WHERE bra.start_date <= ? AND bra.end_date >= ? AND bra.status != ?
      ORDER BY bra.id DESC
    `).all(date, date, "Released") as Promise<any[]>,
    db.prepare("SELECT room_id, name, type, condition FROM equipment").all() as Promise<any[]>,
    db.prepare(`
      SELECT
        room_id,
        equipment_name,
        issue_description,
        reported_date,
        assigned_staff,
        status
      FROM maintenance
    `).all() as Promise<any[]>,
    db.prepare("SELECT room_id, faculty_name, event_name, purpose, purpose_type, timing_override, date, start_time, end_time, status FROM bookings WHERE date = ? AND status = 'Approved'").all(date) as Promise<any[]>,
    db.prepare("SELECT room_id, start_time, end_time FROM bookings WHERE date = ? AND status IN ('Pending', 'HOD Recommended')").all(date) as Promise<any[]>,
    db.prepare(`
      SELECT room_id, purpose, request_type, allocation_note, approved_date, start_time, end_time, status
      FROM temporary_room_allocations
      WHERE approved_date = ?
        AND status IN ('Upcoming', 'Active')
    `).all(date) as Promise<any[]>,
    getChancellorBuildingIds(date),
  ]);

  const normalizedRoomType = normalizeRoomTypeValue(roomType);
  const normalizedEquipmentFilter = normalizeDuplicateValue(equipmentFilter || "");
  const departmentNameById = new Map(departments.map((department: any) => [department.id?.toString(), department.name]));
  const equipmentByRoomId = new Map<string, any[]>();
  equipment.forEach((item: any) => {
    const key = item.room_id?.toString();
    if (!key) return;
    if (!equipmentByRoomId.has(key)) equipmentByRoomId.set(key, []);
    equipmentByRoomId.get(key)?.push(item);
  });

  const activeMaintenanceByRoomId = new Map<string, any[]>();
  maintenance.forEach((item: any) => {
    if (item.status === "Completed") return;
    const key = item.room_id?.toString();
    if (!key) return;
    if (!activeMaintenanceByRoomId.has(key)) activeMaintenanceByRoomId.set(key, []);
    activeMaintenanceByRoomId.get(key)?.push(item);
  });

  const allocationNamesByRoomId = new Map<string, string[]>();
  const allocationIdsByRoomId = new Map<string, Set<string>>();
  const applyDepartmentContext = (roomId: any, nextDepartmentId: any, nextDepartmentName?: string | null) => {
    const key = roomId?.toString();
    if (!key) return;
    if (!allocationNamesByRoomId.has(key)) allocationNamesByRoomId.set(key, []);
    if (!allocationIdsByRoomId.has(key)) allocationIdsByRoomId.set(key, new Set<string>());
    if (nextDepartmentName && !allocationNamesByRoomId.get(key)?.includes(nextDepartmentName)) {
      allocationNamesByRoomId.get(key)?.push(nextDepartmentName);
    }
    if (nextDepartmentId) allocationIdsByRoomId.get(key)?.add(nextDepartmentId.toString());
  };

  departmentAllocations.forEach((allocation: any) =>
    applyDepartmentContext(allocation.room_id, allocation.department_id, allocation.department_name || departmentNameById.get(allocation.department_id?.toString()))
  );
  batchAllocations.forEach((allocation: any) =>
    applyDepartmentContext(allocation.room_id, allocation.department_id, allocation.department_name || departmentNameById.get(allocation.department_id?.toString()))
  );

  const inventoryRoomCount = allRoomsRaw.length;
  const hierarchyLinkedRoomCount = roomsRaw.length;
  const operationalRoomCount = roomsRaw.filter((room: any) => room.building_booking_policy === 'inventory_only' || isLiveAvailabilityVisibleRoom(room)).length;
  const hierarchyExcludedRoomCount = Math.max(0, inventoryRoomCount - hierarchyLinkedRoomCount);
  const supportRoomsExcluded = Math.max(0, hierarchyLinkedRoomCount - operationalRoomCount);

  const roomCandidates = roomsRaw.filter((room: any) => {
    const roomKey = room.id?.toString() || "";
    if (allowedRoomIds && !allowedRoomIds.has(roomKey)) return false;
    if (restrictedLiveView && !["Seminar Hall", "Auditorium", "Mini Auditorium"].includes(normalizeRoomTypeValue(room.room_type))) return false;
    const bookable = isBookableAvailabilityRoom(room) && room.building_booking_policy !== 'inventory_only' && !chancellorBuildingIds.has(String(room.building_id));
    const visible = visibilityScope === "live" ? room.building_booking_policy === 'inventory_only' || isLiveAvailabilityVisibleRoom(room) : bookable;
    if (!visible && !(includeMaintenanceRooms && room.status === "Maintenance" && visibilityScope === "live" && isLiveAvailabilityVisibleRoom(room))) return false;
    if (campusId && !idsEqual(room.campus_id, campusId)) return false;
    if (buildingId && !idsEqual(room.building_id, buildingId)) return false;
    if (blockId && !idsEqual(room.block_id, blockId)) return false;
    if (floorId && !idsEqual(room.floor_id, floorId)) return false;
    if (normalizedRoomType && !matchesLiveAvailabilityRoomTypeFilter(room, normalizedRoomType)) return false;
    if (departmentId) {
      const roomDepartmentIds = allocationIdsByRoomId.get(room.id?.toString() || "");
      if (!roomDepartmentIds?.has(departmentId)) return false;
    }
    if (normalizedEquipmentFilter) {
      const labels = (equipmentByRoomId.get(room.id?.toString() || "") || []).map((item: any) => normalizeDuplicateValue(item.name));
      if (!labels.some((label: string) => label.includes(normalizedEquipmentFilter))) return false;
    }
    return true;
  });

  const roomLookupVariantsById = new Map<string, Set<string>>();
  roomCandidates.forEach((room: any) => {
    const roomKey = room.id?.toString();
    if (!roomKey) return;
    roomLookupVariantsById.set(roomKey, getAvailabilityRoomLookupVariants(room));
  });

  const assignScheduleToRoom = (map: Map<string, any[]>, roomKey: string, schedule: any) => {
    if (!roomKey) return;
    if (!map.has(roomKey)) map.set(roomKey, []);
    map.get(roomKey)?.push(schedule);
  };

  const busySchedules = await getEffectiveSchedulesForDate(date);

  const scheduleByRoomId = new Map<string, any[]>();
  busySchedules.forEach((schedule: any) => {
    const matchedRoomKeys = new Set<string>();
    const directKey = schedule.room_id?.toString();
    if (directKey && roomLookupVariantsById.has(directKey)) {
      matchedRoomKeys.add(directKey);
    }

    getRoomLookupVariants(schedule?.room_label).forEach((labelVariant) => {
      roomLookupVariantsById.forEach((roomVariants, roomKey) => {
        if (roomVariants.has(labelVariant)) {
          matchedRoomKeys.add(roomKey);
        }
      });
    });

    matchedRoomKeys.forEach((roomKey) => assignScheduleToRoom(scheduleByRoomId, roomKey, schedule));
  });

  const approvedBookingsByRoomId = new Map<string, any[]>();
  approvedBookings
    .forEach((booking: any) => {
      const key = booking.room_id?.toString();
      if (!key) return;
      if (!approvedBookingsByRoomId.has(key)) approvedBookingsByRoomId.set(key, []);
      approvedBookingsByRoomId.get(key)?.push(booking);
    });

  const temporaryAllocationsByRoomId = new Map<string, any[]>();
  temporaryAllocations.forEach((allocation: any) => {
    const key = allocation.room_id?.toString();
    if (!key) return;
    if (!temporaryAllocationsByRoomId.has(key)) temporaryAllocationsByRoomId.set(key, []);
    temporaryAllocationsByRoomId.get(key)?.push(allocation);
  });

  const getAudienceLabel = (schedule: any) => {
    const parts = [
      schedule.program,
      schedule.specialization,
      schedule.section ? `Section ${schedule.section}` : "",
      schedule.year_of_study,
      schedule.semester,
    ].filter(Boolean);
    return parts.join(" • ");
  };

  const roomRows = roomCandidates.map((room: any) => {
    const roomKey = room.id?.toString() || "";
    const isChancellorBuilding = chancellorBuildingIds.has(String(room.building_id));
    const isInventoryOnlyBuilding = room.building_booking_policy === 'inventory_only';
    const buildingRestricted = isChancellorBuilding || isInventoryOnlyBuilding;
    const roomBookable = isBookableAvailabilityRoom(room) && !buildingRestricted;
    const roomTypeLabel = normalizeRoomTypeValue(room.room_type) || room.room_type || "Room";
    const roomCapacity = parseInt(room.capacity, 10) || 0;
    const roomEquipment = (equipmentByRoomId.get(roomKey) || []).map((item: any) => item.name).filter(Boolean);
    const roomMaintenance = activeMaintenanceByRoomId.get(roomKey) || [];
    const allRoomSchedules = scheduleByRoomId.get(roomKey) || [];
    const allRoomBookings = approvedBookingsByRoomId.get(roomKey) || [];
    const allRoomTemporaryAllocations = temporaryAllocationsByRoomId.get(roomKey) || [];
    const overlapsWindow = (item: any) => timesOverlap(item.start_time, item.end_time, startTime, endTime);
    const roomSchedules = allRoomSchedules.filter(overlapsWindow);
    const roomBookings = allRoomBookings.filter(overlapsWindow);
    const roomTemporaryAllocations = allRoomTemporaryAllocations.filter(overlapsWindow);
    const pendingRequestCount = pendingBookings.filter((item: any) => idsEqual(item.room_id, room.id) && overlapsWindow(item)).length;
    const roomDepartments = allocationNamesByRoomId.get(roomKey) || [];
    const currentDepartmentMatch = departmentId && allocationIdsByRoomId.get(roomKey)?.has(departmentId);
    const usageCount = roomSchedules.length + roomBookings.length;
    const capacityGap = Math.max(0, roomCapacity - (minCapacity || 0));
    const hasCapacityMismatch = (minCapacity || 0) > 0 && roomCapacity < (minCapacity || 0);

    let status = roomBookable ? "Available" : "Not Bookable";
    let statusReason = roomBookable
      ? "Available according to recorded schedules, approved bookings and temporary allocations. Physical occupancy is not verified."
      : "No recorded conflict in the selected window, but this room is not configured as directly bookable.";
    let currentUsage = "";

    if (isChancellorBuilding) {
      status = "Not Bookable";
      statusReason = "Exclusively assigned to the Chancellor; rooms in this building are not bookable.";
    } else if (isInventoryOnlyBuilding) {
      status = "Not Bookable";
      statusReason = `Building designated for inventory and shared use only; rooms are not bookable. Room record status: ${room.status || "Unknown"}.${roomMaintenance.length > 0 || room.status === "Maintenance" ? " Maintenance is recorded." : ""}`;
    } else if (roomMaintenance.length > 0 || room.status === "Maintenance") {
      status = "Maintenance";
      statusReason = roomMaintenance
        .map((item: any) => `${item.equipment_name || "Maintenance issue"}${item.issue_description ? ` - ${item.issue_description}` : ""}${item.status ? ` (${item.status})` : ""}${item.reported_date ? ` [Reported ${item.reported_date}]` : ""}`)
        .join("; ") || "Room is marked under maintenance.";
    } else if (roomSchedules.length > 0) {
      const sameSession = roomSchedules.length > 1 && roomSchedules.every((schedule: any) =>
        normalizeDuplicateValue(schedule.course_name) === normalizeDuplicateValue(roomSchedules[0]?.course_name) &&
        normalizeDuplicateValue(schedule.faculty) === normalizeDuplicateValue(roomSchedules[0]?.faculty)
      );
      status = "Occupied";
      currentUsage = `${sameSession ? "Combined Class" : "Scheduled"}: ${roomSchedules[0]?.course_name || "Class"}`;
      if (sameSession) {
        const audienceLabels = Array.from(new Set(
          roomSchedules
            .map((schedule: any) => getAudienceLabel(schedule))
            .filter(Boolean)
        ));
        const departmentLabels = Array.from(new Set(
          roomSchedules
            .map((schedule: any) => departmentNameById.get(schedule.department_id?.toString()) || "")
            .filter(Boolean)
        ));
        const facultyLabel = roomSchedules[0]?.faculty ? `Faculty: ${roomSchedules[0].faculty}` : "";
        const departmentSummary = departmentLabels.length === 1
          ? departmentLabels[0]
          : departmentLabels.length > 1
            ? `${departmentLabels.length} departments`
            : "";
        const audienceSummary = audienceLabels.length > 0
          ? audienceLabels.join(" + ")
          : `${roomSchedules.length} academic groups`;

        statusReason = [facultyLabel, departmentSummary, audienceSummary].filter(Boolean).join(" • ");
      } else {
        statusReason = roomSchedules
          .map((schedule: any) => {
            const contextLabel = getAudienceLabel(schedule);
            const departmentName = departmentNameById.get(schedule.department_id?.toString()) || "";
            return [
              schedule.course_name || "Scheduled class",
              schedule.faculty ? `Faculty: ${schedule.faculty}` : "",
              departmentName,
              contextLabel,
            ].filter(Boolean).join(" • ");
          })
          .join("; ");
      }
    } else if (roomBookings.length > 0) {
      status = "Event Booked";
      currentUsage = roomBookings[0]?.event_name || "Approved booking";
      statusReason = roomBookings
        .map((booking: any) =>
          [
            booking.event_name || "Approved booking",
            booking.faculty_name ? `Booked by ${booking.faculty_name}` : "",
            booking.purpose ? `Purpose: ${booking.purpose}` : "",
            booking.purpose_type ? `Type: ${booking.purpose_type}` : "",
            Number(booking.timing_override || 0) === 1 ? "Temporary timing override for this booked period only" : "",
          ].filter(Boolean).join(" • ")
        )
        .join("; ");
    } else if (roomTemporaryAllocations.length > 0) {
      status = "Event Booked";
      currentUsage = roomTemporaryAllocations[0]?.purpose || "Temporary room allocation";
      statusReason = roomTemporaryAllocations
        .map((allocation: any) => [
          allocation.purpose || "Temporary room allocation",
          allocation.request_type ? `Request type: ${allocation.request_type}` : "",
          allocation.allocation_note || "",
          `Reserved ${allocation.start_time}-${allocation.end_time}`,
        ].filter(Boolean).join(" • "))
        .join("; ");
    } else if (hasCapacityMismatch && roomBookable) {
      status = "Capacity Mismatch";
      statusReason = `Room capacity is ${roomCapacity}, below the required ${minCapacity}.`;
    }

    let recommendationScore = 0;
    if (status === "Available") {
      recommendationScore += roomBookable ? 1000 : 0;
      recommendationScore += currentDepartmentMatch ? 150 : 0;
      recommendationScore += normalizedEquipmentFilter && roomEquipment.some((label: string) => normalizeDuplicateValue(label).includes(normalizedEquipmentFilter)) ? 80 : 0;
      recommendationScore += roomCapacity >= (minCapacity || 0) ? Math.max(0, 120 - capacityGap) : 0;
      recommendationScore += Math.max(0, 40 - (usageCount * 10));
    }

    let nextAvailableSlot = "Available for selected time";
    if (status === "Maintenance") nextAvailableSlot = "Available after maintenance clearance";
    else if (!roomBookable) nextAvailableSlot = "Not directly bookable";
    else if (status === "Capacity Mismatch") nextAvailableSlot = "Capacity does not meet requirement";
    else if (status !== "Available") {
      const toMinutes = (value: string) => { const [hours, minutes] = value.split(":").map(Number); return hours * 60 + minutes; };
      const duration = toMinutes(endTime) - toMinutes(startTime);
      const nextStart = findNextRecordedWindow(startTime, endTime, [...allRoomSchedules, ...allRoomBookings, ...allRoomTemporaryAllocations]);
      nextAvailableSlot = nextStart
        ? `${nextStart} for ${duration} minutes (recorded availability)`
        : "No matching window found today";
    }

    const recordedFreeSlots = buildingRestricted || roomMaintenance.length || room.status === "Maintenance" ? [] : findRecordedFreeSlots(slotRangeStart, slotRangeEnd, [...allRoomSchedules, ...allRoomBookings, ...allRoomTemporaryAllocations]);
    const recordedBusySlots = buildingRestricted ? [] : getRecordedBusySlots(slotRangeStart, slotRangeEnd, [
      ...allRoomSchedules.map((item: any) => ({ start_time: item.start_time, end_time: item.end_time, type: "Scheduled class" })),
      ...allRoomBookings.map((item: any) => ({ start_time: item.start_time, end_time: item.end_time, type: "Approved booking" })),
      ...allRoomTemporaryAllocations.map((item: any) => ({ start_time: item.start_time, end_time: item.end_time, type: "Temporary allocation" })),
    ]);
    if (recordedBusySlots && !buildingRestricted && (roomMaintenance.length || room.status === "Maintenance")) recordedBusySlots.unshift({ startTime: slotRangeStart, endTime: slotRangeEnd, type: "Maintenance" });
    return {
      id: room.id,
      roomId: room.room_id,
      roomNumber: room.room_number,
      roomName: room.room_name || "",
      roomType: roomTypeLabel,
      capacity: roomCapacity,
      campusId: room.campus_id,
      campusName: room.campus_name,
      buildingId: room.building_id,
      buildingName: room.building_name,
      blockId: room.block_id,
      blockName: room.block_name,
      floorId: room.floor_id,
      floorName: room.floor_number,
      departmentName: roomDepartments.join(", "),
      status,
      statusReason,
      currentUsage,
      nextAvailableSlot,
      recordedFreeSlots: recordedFreeSlots || [],
      recordedBusySlots: recordedBusySlots || [],
      busySlotsUnavailableReason: buildingRestricted ? "This building is not bookable; booking intervals are not shown." : recordedBusySlots === null ? "Cannot display all recorded conflicts: a conflict has invalid or incomplete times." : "",
      slotsUnavailableReason: isChancellorBuilding ? "Exclusively assigned to the Chancellor; not bookable." : isInventoryOnlyBuilding ? "Inventory and shared-use building; not bookable." : roomMaintenance.length || room.status === "Maintenance" ? "Maintenance prevents availability until cleared." : recordedFreeSlots === null ? "Cannot calculate slots: a recorded conflict has invalid or incomplete times." : "",
      directlyBookable: roomBookable,
      exclusivelyAssignedToChancellor: isChancellorBuilding,
      inventoryOnlyBuilding: isInventoryOnlyBuilding,
      roomManagementStatus: room.status || null,
      hasRecordedMaintenance: roomMaintenance.length > 0 || room.status === "Maintenance",
      equipment: roomEquipment,
      recommendationScore,
      availableForBooking: status === "Available" && roomBookable,
      pendingRequestCount,
      mappedToSelectedDepartment: Boolean(currentDepartmentMatch),
      aliases: getRoomAliasTokens(room.room_aliases),
      _sourceRoom: room,
    };
  });

  const visibleRoomRows = restrictedLiveView
    ? roomRows.filter((room: any) => room.directlyBookable).map((room: any) => {
        // Shared-hall users need conflict status, not another user's booking or timetable details.
        if (room.status === "Occupied" || room.status === "Event Booked") {
          return { ...room, currentUsage: room.status, statusReason: "A recorded conflict overlaps the selected time." };
        }
        if (room.status === "Maintenance") {
          return { ...room, currentUsage: "Maintenance", statusReason: "Maintenance prevents availability until cleared." };
        }
        return room;
      })
    : roomRows;
  const recommendedRooms = visibleRoomRows
    .filter((room: any) => room.availableForBooking)
    .sort((left: any, right: any) => right.recommendationScore - left.recommendationScore)
    .slice(0, 3)
    .map((room: any, index: number) => ({
      ...room,
      status: "Best Suitable",
      availableForBooking: true,
      statusReason: [
        `Recommended because capacity is ${room.capacity}.`,
        room.mappedToSelectedDepartment ? "Mapped to the selected department." : "",
        normalizedEquipmentFilter && room.equipment.some((label: string) => normalizeDuplicateValue(label).includes(normalizedEquipmentFilter))
          ? `${equipmentFilter} is available.`
          : "",
        "No recorded timetable clash, approved booking or temporary allocation in the selected window; physical occupancy is not verified.",
      ].filter(Boolean).join(" "),
      currentUsage: `Recommendation rank #${index + 1}`,
    }));

  const recommendedRoomIds = new Set(recommendedRooms.map((room: any) => room.id?.toString()));
  const statusAdjustedRooms = visibleRoomRows.map((room: any) => {
    if (!markRecommendedStatus || !recommendedRoomIds.has(room.id?.toString())) return room;
    const recommendedRoom = recommendedRooms.find((item: any) => idsEqual(item.id, room.id));
    return recommendedRoom ? { ...room, ...recommendedRoom } : room;
  });

  const sortedRooms = [...statusAdjustedRooms].sort((left: any, right: any) => {
    if (left.buildingName !== right.buildingName) {
      return left.buildingName.localeCompare(right.buildingName, undefined, { sensitivity: "base" });
    }
    if (left.blockName !== right.blockName) {
      return left.blockName.localeCompare(right.blockName, undefined, { numeric: true, sensitivity: "base" });
    }
    const leftFloor = Number(left.floorName);
    const rightFloor = Number(right.floorName);
    if (Number.isFinite(leftFloor) && Number.isFinite(rightFloor) && leftFloor !== rightFloor) {
      return leftFloor - rightFloor;
    }
    if ((left.floorName || "") !== (right.floorName || "")) {
      return String(left.floorName || "").localeCompare(String(right.floorName || ""), undefined, { numeric: true, sensitivity: "base" });
    }
    return (left.roomNumber || "").localeCompare((right.roomNumber || ""), undefined, { numeric: true, sensitivity: "base" });
  });

  return {
    summary: {
      inventoryRooms: restrictedLiveView ? sortedRooms.length : inventoryRoomCount,
      hierarchyLinkedRooms: restrictedLiveView ? sortedRooms.length : hierarchyLinkedRoomCount,
      operationalRooms: restrictedLiveView ? sortedRooms.length : operationalRoomCount,
      hierarchyExcludedRooms: restrictedLiveView ? 0 : hierarchyExcludedRoomCount,
      supportRoomsExcluded: restrictedLiveView ? 0 : supportRoomsExcluded,
      totalRooms: sortedRooms.length,
      available: sortedRooms.filter((room: any) => room.status === "Available").length,
      occupied: sortedRooms.filter((room: any) => room.status === "Occupied").length,
      booked: sortedRooms.filter((room: any) => room.status === "Event Booked").length,
      maintenance: sortedRooms.filter((room: any) => room.status === "Maintenance").length,
      notBookable: sortedRooms.filter((room: any) => room.status === "Not Bookable").length,
      capacityMismatch: sortedRooms.filter((room: any) => room.status === "Capacity Mismatch").length,
      bestSuitable: recommendedRooms.length,
    },
    recommendedRooms,
    rooms: sortedRooms,
  };
};

const addMinutesToTimeValue = (time: string, minutesToAdd: number) => {
  const [hours, minutes] = (time || "00:00").split(":").map(Number);
  if ([hours, minutes].some(value => Number.isNaN(value))) return time || "00:00";
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  date.setMinutes(date.getMinutes() + minutesToAdd);
  return `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}`;
};

const getCurrentOperationalRoomSnapshot = async (date: string, time: string) => {
  const snapshot = await getSharedAvailabilitySnapshot({
    date,
    startTime: time,
    endTime: addMinutesToTimeValue(time, 1),
    includeMaintenanceRooms: true,
    markRecommendedStatus: false,
    visibilityScope: "live",
  });

  return {
    summary: snapshot.summary,
    rooms: snapshot.rooms.map((room: any) => {
      const { _sourceRoom, ...payload } = room;
      return payload;
    }),
  };
};

const getBookingDepartmentName = async (booking: any) => {
  if (!booking?.department_id) return null;
  const department = await db.prepare("SELECT name FROM departments WHERE id = ?").get(booking.department_id) as any;
  return department?.name || null;
};

const getDigitalTwinCategoryLabel = (room: any, status?: string) => {
  const normalizedRoomType = normalizeRoomTypeValue(room?.roomType || room?.room_type);
  if (status === "Not Bookable") {
    if (["Server Room", "Electrical Room", "Maintenance Room", "Store Room"].includes(normalizedRoomType)) return "Utility";
    if (normalizedRoomType === "Office") return "Admin Use";
    return "Restricted";
  }
  if ([
    "Classroom",
    "Smart Classroom",
    "Lecture Hall",
    "Tutorial Room",
    "Multipurpose Classroom",
    "Multipurpose Lecture Hall",
  ].includes(normalizedRoomType)) return "Classrooms";
  if ([
    "Lab",
    "Computer Lab",
    "Research Lab",
    "Language Lab",
    "Workshop",
    "Studio",
    "Classroom Lab",
    "Multipurpose Lab",
  ].includes(normalizedRoomType)) return "Labs";
  if (normalizedRoomType === "Seminar Hall") return "Seminar Halls";
  if (["Auditorium", "Mini Auditorium"].includes(normalizedRoomType)) return "Auditoriums";
  if (["Meeting Room", "Conference Room", "Board Room"].includes(normalizedRoomType)) return "Meeting Rooms";
  return "Other";
};

const isDecisionRole = (role: string) => isAdminRole(role) || ["Dean (P&M)", "Deputy Dean (P&M)"].includes(role);
const openBookingStatuses = [
  "Pending",
  "HOD Recommended",
  "Approved",
  "No Room Available",
  "Awaiting Alternative Response",
  "Waitlisted",
  "Clarification Required",
];
const bookingDeanWorkflowStatuses = ["Approved", "Rejected", "Postponed", "No Room Available", "Waitlisted", "Clarification Required"];
const bookingRequesterRevisionStatuses = ["No Room Available", "Waitlisted", "Clarification Required", "Postponed", "Awaiting Alternative Response"];
const normalizeBookingRequestType = (value: any) =>
  value?.toString().trim() === "Additional Room" ? "Additional Room" : "Department Room";
const isAdditionalRoomBooking = (booking: any) => normalizeBookingRequestType(booking?.request_type) === "Additional Room";
const hasInvalidOptionalCapacity = (value: any) => value !== undefined && value !== null && value !== "" && (!/^\d+$/.test(String(value).trim()) || Number(value) < 1 || !Number.isSafeInteger(Number(value)));
const normalizeBookingRequesterValue = (value: any) => value?.toString().trim().toLowerCase() || "";
const isBookingRequester = (booking: any, user: any) => {
  const bookingRequesterUserId = booking?.requester_user_id?.toString().trim();
  const currentUserId = user?.id?.toString().trim();
  if (bookingRequesterUserId && currentUserId && bookingRequesterUserId === currentUserId) return true;
  const bookingRequesterName = normalizeBookingRequesterValue(booking?.faculty_name);
  const currentUserName = normalizeBookingRequesterValue(user?.name);
  return !!bookingRequesterName && bookingRequesterName === currentUserName;
};
const getAccessibleDepartmentIdSet = (user: any) =>
  new Set(
    (Array.isArray(user?.assigned_department_ids) ? user.assigned_department_ids : [])
      .map((departmentId: any) => departmentId?.toString())
      .filter(Boolean)
  );

const getAccessibleSchoolIdSet = (user: any) =>
  new Set(
    (Array.isArray(user?.assigned_school_ids) ? user.assigned_school_ids : [])
      .map((schoolId: any) => schoolId?.toString())
      .filter(Boolean)
  );

const canManageHodRoomAllocations = (role: unknown) => {
  const normalizedRole = normalizeRoleLabel(role);
  return isAdminRole(role) || ["dean (p&m)", "infrastructure manager"].includes(normalizedRole);
};

const canManageSpaceAssignments = (role: unknown) => {
  const normalizedRole = normalizeRoleLabel(role);
  return isAdminRole(role) || ["dean (p&m)", "infrastructure manager"].includes(normalizedRole);
};

const normalizeSpaceAssignmentPayload = async (payload: any) => {
  const next = { ...(payload || {}) };
  if (next.start_date) next.start_date = assignmentCalendarDate(next.start_date) || next.start_date;
  if (next.end_date) next.end_date = assignmentCalendarDate(next.end_date) || next.end_date;
  const assigneeType = next.assignee_type?.toString().trim();
  const scopeType = next.scope_type?.toString().trim();
  if (!["Official", "Department"].includes(assigneeType)) {
    throw new Error("Select Official or Department as the assignee.");
  }
  if (!["Building", "Block", "Floor", "Room"].includes(scopeType)) {
    throw new Error("Select Building, Block, Floor, or Room as the assignment scope.");
  }
  next.exclusive_to_chancellor = normalizeBooleanLikeValue(next.exclusive_to_chancellor, false) ? 1 : 0;
  if (next.exclusive_to_chancellor && (assigneeType !== "Official" || scopeType !== "Building")) {
    throw new Error("Chancellor exclusivity is available only for an official's building assignment.");
  }
  if (assigneeType === "Official") {
    if (!next.official_id && next.official_user_id) {
      const legacyOfficial = await db.prepare("SELECT id FROM officials WHERE linked_user_id = ?").get(next.official_user_id) as any;
      if (legacyOfficial) next.official_id = legacyOfficial.id;
    }
    if (!next.official_id) throw new Error("Select the official receiving this space assignment.");
    const official = await db.prepare(`
      SELECT o.id, o.linked_user_id, u.role, u.designation
      FROM officials o
      LEFT JOIN users u ON u.id = o.linked_user_id
      WHERE o.id = ?
    `).get(next.official_id) as any;
    if (!official) throw new Error("Please select a valid official.");
    const today = getCurrentScopedDate();
    const activeResponsibilities = await db.prepare(`
      SELECT pra.id
      FROM official_responsibility_assignments pra
      INNER JOIN personnel_designations pd ON pd.id = pra.designation_id
      WHERE pra.official_id = ?
        AND LOWER(COALESCE(pra.status, '')) = 'active'
        AND (pra.effective_from IS NULL OR pra.effective_from = '' OR pra.effective_from <= ?)
        AND (pra.effective_to IS NULL OR pra.effective_to = '' OR pra.effective_to >= ?)
        AND LOWER(COALESCE(pd.status, '')) = 'active'
      LIMIT 1
    `).get(next.official_id, today, today) as any;
    const isHodOfficial = normalizeRoleLabel(official.role) === "hod" || isHodDesignationName(official.designation);
    if (!activeResponsibilities && !isHodOfficial) {
      throw new Error("Assign an active Leadership or Department Responsibility to this official before assigning space.");
    }
    if (next.exclusive_to_chancellor) {
      const chancellor = await db.prepare(`SELECT ora.id FROM official_responsibility_assignments ora JOIN personnel_designations pd ON pd.id = ora.designation_id WHERE ora.official_id = ? AND LOWER(TRIM(ora.status)) = 'active' AND LOWER(TRIM(pd.status)) = 'active' AND LOWER(TRIM(pd.designation_name)) = 'chancellor' LIMIT 1`).get(next.official_id) as any;
      if (!chancellor) throw new Error("Chancellor exclusivity requires an active Chancellor designation for this official.");
    }
    next.department_id = null;
    next.official_user_id = null;
  } else {
    if (!next.department_id) throw new Error("Select the department receiving this space assignment.");
    const department = await db.prepare("SELECT id FROM departments WHERE id = ?").get(next.department_id) as any;
    if (!department) throw new Error("Please select a valid department.");
    next.official_user_id = null;
    next.official_id = null;
  }

  let building: any = null;
  let block: any = null;
  let floor: any = null;
  let room: any = null;
  if (scopeType === "Building") {
    building = await db.prepare("SELECT id FROM buildings WHERE id = ?").get(next.building_id) as any;
    if (!building) throw new Error("Select a valid building.");
    next.block_id = null;
    next.floor_id = null;
    next.room_id = null;
  } else if (scopeType === "Block") {
    block = await db.prepare("SELECT id, building_id FROM blocks WHERE id = ?").get(next.block_id) as any;
    if (!block) throw new Error("Select a valid block.");
    next.building_id = block.building_id;
    next.floor_id = null;
    next.room_id = null;
  } else if (scopeType === "Floor") {
    floor = await db.prepare("SELECT id, block_id FROM floors WHERE id = ?").get(next.floor_id) as any;
    if (!floor) throw new Error("Select a valid floor.");
    block = await db.prepare("SELECT id, building_id FROM blocks WHERE id = ?").get(floor.block_id) as any;
    if (!block) throw new Error("The selected floor has no valid block.");
    next.block_id = block.id;
    next.building_id = block.building_id;
    next.room_id = null;
  } else {
    room = await db.prepare("SELECT id, floor_id FROM rooms WHERE id = ?").get(next.room_id) as any;
    if (!room) throw new Error("Select a valid room.");
    floor = await db.prepare("SELECT id, block_id FROM floors WHERE id = ?").get(room.floor_id) as any;
    block = floor ? await db.prepare("SELECT id, building_id FROM blocks WHERE id = ?").get(floor.block_id) as any : null;
    if (!floor || !block) throw new Error("The selected room does not have a complete building location.");
    next.floor_id = floor.id;
    next.block_id = block.id;
    next.building_id = block.building_id;
  }

  next.assignment_role = next.assignment_role?.toString().trim() || (assigneeType === "Official" ? "Primary Office" : "Department Space");
  next.use_mode = next.use_mode?.toString().trim() || "Administrative";
  next.status = next.status?.toString().trim() || "Active";
  if (next.start_date && next.end_date && next.start_date > next.end_date) {
    throw new Error("End date cannot be earlier than start date.");
  }
  return next;
};

const getApprovedBookingConflict = async (booking: any, excludeId?: string | number) => {
  if (!booking?.room_id || !booking?.date || !booking?.start_time || !booking?.end_time) return null;
  return await db.prepare(`
    SELECT id FROM bookings
    WHERE room_id = ?
    AND date = ?
    AND status = 'Approved'
    ${excludeId ? "AND id != ?" : ""}
    AND NOT (end_time <= ? OR start_time >= ?)
  `).get(
    booking.room_id,
    booking.date,
    ...(excludeId ? [excludeId] : []),
    booking.start_time,
    booking.end_time
  ) as any;
};

// This repeats the vacancy-screen timetable check on the server. UI filtering is
// helpful, but it must not be the only protection because requests can be sent
// directly or a timetable can change while a requester is deciding.
const getTimetableBookingConflict = async (booking: any) => {
  if (!booking?.room_id || !booking?.date || !booking?.start_time || !booking?.end_time) return null;
  const effectiveSchedules = await getEffectiveSchedulesForDate(
    booking.date,
    (schedule: any) => idsEqual(schedule?.room_id, booking.room_id),
  );
  return effectiveSchedules.find((schedule: any) =>
    timesOverlap(schedule.start_time, schedule.end_time, booking.start_time, booking.end_time),
  ) || null;
};

const getDuplicateOpenBookingRequest = async (booking: any, excludeId?: string | number) => {
  if ((!booking?.requester_user_id && !booking?.faculty_name) || !booking?.room_id || !booking?.date || !booking?.start_time || !booking?.end_time) return null;
  const requesterUserId = booking?.requester_user_id?.toString().trim();
  if (requesterUserId) {
    return await db.prepare(`
      SELECT id FROM bookings
      WHERE requester_user_id = ?
      AND room_id = ?
      AND date = ?
      AND start_time = ?
      AND end_time = ?
      AND status IN (${openBookingStatuses.map(() => "?").join(", ")})
      ${excludeId ? "AND id != ?" : ""}
    `).get(
      requesterUserId,
      booking.room_id,
      booking.date,
      booking.start_time,
      booking.end_time,
      ...openBookingStatuses,
      ...(excludeId ? [excludeId] : [])
    ) as any;
  }
  return await db.prepare(`
    SELECT id FROM bookings
    WHERE LOWER(TRIM(faculty_name)) = LOWER(TRIM(?))
    AND room_id = ?
    AND date = ?
    AND start_time = ?
    AND end_time = ?
    AND status IN (${openBookingStatuses.map(() => "?").join(", ")})
    ${excludeId ? "AND id != ?" : ""}
  `).get(
    booking.faculty_name,
    booking.room_id,
    booking.date,
    booking.start_time,
    booking.end_time,
    ...openBookingStatuses,
    ...(excludeId ? [excludeId] : [])
  ) as any;
};

const getCompetingOpenBookingRequests = async (booking: any, excludeId?: string | number) => {
  if (!booking?.room_id || !booking?.date || !booking?.start_time || !booking?.end_time) return [];
  return await db.prepare(`
    SELECT id, faculty_name, event_name FROM bookings
    WHERE room_id = ?
    AND date = ?
    AND status IN ('Pending', 'HOD Recommended')
    ${excludeId ? "AND id != ?" : ""}
    AND NOT (end_time <= ? OR start_time >= ?)
  `).all(
    booking.room_id,
    booking.date,
    ...(excludeId ? [excludeId] : []),
    booking.start_time,
    booking.end_time
  ) as any[];
};

const notifyBookingAuthorities = async (booking: any, title: string, message: string) => {
  const departmentName = await getBookingDepartmentName(booking);
  await createRoleNotifications([
    ...(departmentName ? [{ role: 'HOD', department: departmentName }] : []),
    ...['Dean (P&M)', 'Deputy Dean (P&M)', 'Administrator', 'Admin', 'Master Admin'].map(role => ({ role })),
  ], title, message);
};

const alertWaitlistedBookingsForFreedSlot = async (releasedBooking: any) => {
  if (!releasedBooking?.room_id || !releasedBooking?.date || !releasedBooking?.start_time || !releasedBooking?.end_time) return;

  const waitlistedBookings = await db.prepare(`
    SELECT *
    FROM bookings
    WHERE status = 'Waitlisted'
      AND room_id = ?
      AND date = ?
      AND id != ?
      AND NOT (end_time <= ? OR start_time >= ?)
  `).all(
    releasedBooking.room_id,
    releasedBooking.date,
    releasedBooking.id || 0,
    releasedBooking.start_time,
    releasedBooking.end_time,
  ) as any[];

  for (const waitlistedBooking of waitlistedBookings) {
    const title = "Room may now be available";
    const message = `A previously approved booking for your requested room and time was released. Your waitlisted request can now be reviewed.`;
    await createRequesterNotification(waitlistedBooking, title, message);
    await notifyBookingAuthorities(waitlistedBooking, title, message);
  }
};

const getBookingWorkflowItems = async (booking: any) => {
  if (!booking) return [];
  if (booking.request_group_id) {
    return await db.prepare("SELECT * FROM bookings WHERE request_group_id = ? ORDER BY date ASC, start_time ASC, id ASC").all(booking.request_group_id) as any[];
  }
  return [booking];
};

const canAccessBookingWorkflow = async (booking: any, user: any) => {
  if (!booking || !user) return false;
  if (isDecisionRole(user.role)) return true;
  if (isBookingRequester(booking, user)) return true;
  if (user.role === "HOD" && booking.department_id != null) {
    const departmentIds = getAccessibleDepartmentIdSet(user);
    if (departmentIds.has(booking.department_id.toString())) return true;
  }
  return false;
};

const sanitizeBookingAlternative = (alternative: any, canViewInternalDetails: boolean) => {
  if (canViewInternalDetails) return alternative;
  const { internal_candidate_room_ids, ...safeAlternative } = alternative || {};
  return safeAlternative;
};

const deriveTemporaryAllocationStatus = (date: string, startTime: string, endTime: string) => {
  const now = new Date();
  const start = new Date(`${date}T${startTime}`);
  const end = new Date(`${date}T${endTime}`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "Upcoming";
  if (now < start) return "Upcoming";
  if (now >= start && now < end) return "Active";
  return "Completed";
};

const getLatestDepartmentAllocationForRoom = async (roomId?: string | number | null, referenceDate?: any, database: DatabaseClient = db) => {
  if (!roomId) return null;
  const date = assignmentCalendarDate(referenceDate) || getCurrentIndiaDate();
  const { start: startCondition, end: endCondition } = allocationDatePredicates(database.dialect);
  return await database.prepare(`
    SELECT *
    FROM department_allocations
    WHERE room_id = ?
      AND COALESCE(status, 'Active') != 'Released'
      AND (${startCondition})
      AND (${endCondition})
    ORDER BY
      CASE WHEN COALESCE(status, 'Active') = 'Active' THEN 0 ELSE 1 END,
      end_date DESC,
      id DESC
    LIMIT 1
  `).get(roomId, date, date) as any;
};

const refreshTemporaryRoomAllocationStatuses = async () => {
  await ensureTemporaryRoomAllocationsTable();
  const allocations = await db.prepare(`
    SELECT *
    FROM temporary_room_allocations
    WHERE status IN ('Upcoming', 'Active')
  `).all() as any[];
  for (const allocation of allocations) {
    const nextStatus = deriveTemporaryAllocationStatus(allocation.approved_date, allocation.start_time, allocation.end_time);
    if (nextStatus !== allocation.status) {
      await db.prepare(`
        UPDATE temporary_room_allocations
        SET status = ?, released_at = CASE WHEN ? = 'Completed' THEN CURRENT_TIMESTAMP ELSE released_at END, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(nextStatus, nextStatus, allocation.id);
      const relatedBooking = allocation.booking_id
        ? await db.prepare("SELECT * FROM bookings WHERE id = ?").get(allocation.booking_id) as any
        : null;
      if (relatedBooking) {
        if (nextStatus === "Active") {
          await createBookingActivityLog(relatedBooking, { name: "System", role: "System" }, {
            actionType: "temporary_allocation_started",
            title: "Temporary allocation started",
            message: `Temporary access started for Room ${relatedBooking.room_id || allocation.room_id}.`,
            statusTo: relatedBooking.status ?? null,
            roomIdTo: allocation.room_id ?? null,
            noteText: allocation.allocation_note || null,
          });
          await createRequesterNotification(relatedBooking, "Temporary allocation started", `${relatedBooking.event_name || "Your request"} now has active temporary room access.`);
        }
        if (nextStatus === "Completed") {
          await createBookingActivityLog(relatedBooking, { name: "System", role: "System" }, {
            actionType: "temporary_allocation_completed",
            title: "Temporary allocation completed",
            message: `Temporary access ended and the room returned to its original department.`,
            statusTo: relatedBooking.status ?? null,
            roomIdTo: allocation.room_id ?? null,
            noteText: allocation.allocation_note || null,
          });
          await createRequesterNotification(relatedBooking, "Temporary allocation ended", `${relatedBooking.event_name || "Your request"} completed and the temporary room access window has ended.`);
          const temporaryDepartmentName = await getDepartmentNameById(allocation.temporary_department_id);
          const originalDepartmentName = await getDepartmentNameById(allocation.original_department_id);
          if (temporaryDepartmentName) {
            await createNotification("HOD", null, "Temporary allocation ended", `Temporary access for ${relatedBooking.event_name || "a request"} has ended.`, temporaryDepartmentName);
          }
          if (originalDepartmentName) {
            await createNotification("HOD", null, "Room returned to department", `Room access has returned to the original department after temporary use.`, originalDepartmentName);
          }
        }
      }
    }
  }
};

let temporaryAllocationStatusTimer: ReturnType<typeof setInterval> | null = null;
const startTemporaryAllocationStatusScheduler = () => {
  if (temporaryAllocationStatusTimer) return;
  temporaryAllocationStatusTimer = setInterval(() => {
    void refreshTemporaryRoomAllocationStatuses().catch(error => {
      console.error("Temporary allocation status refresh failed:", error);
    });
  }, 60_000);
};

const syncTemporaryRoomAllocationForBooking = async (booking: any, actor?: { name?: string | null; role?: string | null } | null, database: DatabaseClient = db) => {
  await ensureTemporaryRoomAllocationsTable();
  if (!booking?.id) return;

  const existingAllocation = await database.prepare("SELECT * FROM temporary_room_allocations WHERE booking_id = ?").get(booking.id) as any;
  const shouldHaveAllocation = isAdditionalRoomBooking(booking)
    && booking.status === "Approved"
    && booking.room_id
    && booking.department_id
    && booking.date
    && booking.start_time
    && booking.end_time;

  if (!shouldHaveAllocation) {
    if (existingAllocation && existingAllocation.status !== "Revoked") {
      await database.prepare(`
        UPDATE temporary_room_allocations
        SET status = 'Revoked', released_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE booking_id = ?
      `).run(booking.id);
    }
    return;
  }

  const bookingDate = assignmentCalendarDate(booking.date);
  if (!bookingDate) throw new Error('A valid booking date is required for temporary allocation.');
  const originalAllocation = await getLatestDepartmentAllocationForRoom(booking.room_id, bookingDate, database);
  const nextStatus = deriveTemporaryAllocationStatus(bookingDate, booking.start_time, booking.end_time);
  const payload = [
    booking.request_group_id ?? null,
    booking.room_id,
    booking.department_id,
    originalAllocation?.department_id ?? null,
    bookingDate,
    booking.start_time,
    booking.end_time,
    booking.purpose || null,
    booking.request_type || null,
    booking.allocation_note || null,
    actor?.name || booking.decided_by || null,
    actor?.role || null,
    nextStatus,
    booking.id,
  ];

  if (existingAllocation) {
    await database.prepare(`
      UPDATE temporary_room_allocations
      SET
        request_group_id = ?,
        room_id = ?,
        temporary_department_id = ?,
        original_department_id = ?,
        approved_date = ?,
        start_time = ?,
        end_time = ?,
        purpose = ?,
        request_type = ?,
        allocation_note = ?,
        assigned_by = ?,
        assigned_role = ?,
        status = ?,
        released_at = CASE WHEN ? = 'Completed' THEN COALESCE(released_at, CURRENT_TIMESTAMP) ELSE NULL END,
        updated_at = CURRENT_TIMESTAMP
      WHERE booking_id = ?
    `).run(...payload, nextStatus);
    return;
  }

  await database.prepare(`
    INSERT INTO temporary_room_allocations (
      booking_id,
      request_group_id,
      room_id,
      temporary_department_id,
      original_department_id,
      approved_date,
      start_time,
      end_time,
      purpose,
      request_type,
      allocation_note,
      assigned_by,
      assigned_role,
      status,
      released_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'Completed' THEN CURRENT_TIMESTAMP ELSE NULL END)
  `).run(
    booking.id,
    booking.request_group_id ?? null,
    booking.room_id,
    booking.department_id,
    originalAllocation?.department_id ?? null,
    bookingDate,
    booking.start_time,
    booking.end_time,
    booking.purpose || null,
    booking.request_type || null,
    booking.allocation_note || null,
    actor?.name || booking.decided_by || null,
    actor?.role || null,
    nextStatus,
    nextStatus,
  );
};

const getTemporaryAllocationConflict = async (roomId: any, date: string, startTime: string, endTime: string, excludeBookingId?: string | number) => {
  await ensureTemporaryRoomAllocationsTable();
  await refreshTemporaryRoomAllocationStatuses();
  return await db.prepare(`
    SELECT id, booking_id
    FROM temporary_room_allocations
    WHERE room_id = ?
      AND approved_date = ?
      AND status IN ('Upcoming', 'Active')
      ${excludeBookingId ? "AND booking_id != ?" : ""}
      AND NOT (end_time <= ? OR start_time >= ?)
    LIMIT 1
  `).get(
    roomId,
    date,
    ...(excludeBookingId ? [excludeBookingId] : []),
    startTime,
    endTime,
  ) as any;
};

const getTemporaryAllocationScheduleConflict = async (roomId: any, dayOfWeek: string, startTime: string, endTime: string) => {
  if (!roomId || !dayOfWeek || !startTime || !endTime) return null;
  await ensureTemporaryRoomAllocationsTable();
  await refreshTemporaryRoomAllocationStatuses();
  const allocations = await db.prepare(`
    SELECT id, approved_date, start_time, end_time, status
    FROM temporary_room_allocations
    WHERE room_id = ? AND status IN ('Upcoming', 'Active')
  `).all(roomId) as any[];
  return allocations.find((allocation: any) => {
    const allocationDay = new Date(`${allocation.approved_date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
    return allocationDay === dayOfWeek && timesOverlap(allocation.start_time, allocation.end_time, startTime, endTime);
  }) || null;
};

const applyBookingQueryFilters = (bookings: any[], query: any) => {
  const requestedStatus = query.status?.toString().trim() || "";
  const requestedDepartmentId = query.department_id?.toString() || query.departmentId?.toString() || "";
  const requestedRequestType = query.requestType?.toString().trim() || query.request_type?.toString().trim() || "";
  const requestedAssignment = query.assignment?.toString().trim() || "";
  const requestedDecision = query.decision?.toString().trim() || "";

  return bookings.filter((booking: any) => {
    if (requestedStatus && booking?.status !== requestedStatus) return false;
    if (requestedDepartmentId && !idsEqual(booking?.department_id, requestedDepartmentId)) return false;
    if (requestedRequestType && booking?.request_type !== requestedRequestType) return false;
    if (requestedAssignment === "assigned" && !booking?.room_id) return false;
    if (requestedAssignment === "unassigned" && booking?.room_id) return false;
    if (requestedDecision === "ready") {
      const isReadyForDecision = ["Pending", "HOD Recommended"].includes(booking?.status) && !!booking?.room_id;
      if (!isReadyForDecision) return false;
    }
    return true;
  });
};

await backfillNotificationsIfEmpty();

const textCatalogValue = (value: any) => value?.toString().trim().replace(/\s+/g, " ") || "";

app.post("/api/room-classification-catalog/import", authenticate, async (req, res) => {
  if (!canManageRoomClassificationCatalog((req as any).user?.role)) {
    return res.status(403).json({ error: "Only Admin or Master Admin can import the room classification catalog." });
  }

  const categories = Array.from(new Set((Array.isArray(req.body?.categories) ? req.body.categories : [])
    .map(textCatalogValue).filter(Boolean)));
  const types = Array.from(new Set((Array.isArray(req.body?.types) ? req.body.types : [])
    .map(textCatalogValue).filter(Boolean)));
  const mappings = (Array.isArray(req.body?.mappings) ? req.body.mappings : [])
    .map((item: any) => ({ category: textCatalogValue(item?.category), type: textCatalogValue(item?.type) }))
    .filter((item: any) => item.category && item.type);

  if (categories.length === 0 || types.length === 0 || mappings.length === 0) {
    return res.status(400).json({ error: "The room classification workbook must provide usage categories, room types, and category-to-room-type mappings." });
  }
  if (categories.length > 500 || types.length > 5000 || mappings.length > 10000) {
    return res.status(400).json({ error: "The catalog import exceeds the permitted workbook size." });
  }

  try {
    const result = await db.transaction(async (transactionDb) => {
      const insertCategory = transactionDb.prepare("INSERT INTO room_usage_categories (category_name, status) VALUES (?, 'Active') ON CONFLICT(category_name) DO UPDATE SET status = 'Active'");
      const insertType = transactionDb.prepare("INSERT INTO room_type_catalog (type_name, status) VALUES (?, 'Active') ON CONFLICT(type_name) DO UPDATE SET status = 'Active'");
      for (const category of categories) await insertCategory.run(category);
      for (const type of types) await insertType.run(type);

      const categoryRows = await transactionDb.prepare("SELECT id, category_name FROM room_usage_categories").all() as any[];
      const typeRows = await transactionDb.prepare("SELECT id, type_name FROM room_type_catalog").all() as any[];
      const categoryByName = new Map(categoryRows.map(row => [textCatalogValue(row.category_name).toLowerCase(), row.id]));
      const typeByName = new Map(typeRows.map(row => [textCatalogValue(row.type_name).toLowerCase(), row.id]));
      const insertMapping = transactionDb.prepare("INSERT INTO room_type_usage_mappings (room_type_id, usage_category_id, status, is_primary) VALUES (?, ?, 'Active', 0) ON CONFLICT(room_type_id, usage_category_id) DO UPDATE SET status = 'Active'");
      let importedMappings = 0;
      for (const mapping of mappings) {
        const categoryId = categoryByName.get(mapping.category.toLowerCase());
        const typeId = typeByName.get(mapping.type.toLowerCase());
        if (!categoryId || !typeId) continue;
        await insertMapping.run(typeId, categoryId);
        importedMappings += 1;
      }
      return { categories: categories.length, types: types.length, mappings: importedMappings };
    });
    bustServerCache("room_usage_categories");
    bustServerCache("room_type_catalog");
    bustServerCache("room_type_usage_mappings");
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Room classification import failed." });
  }
});

app.post("/api/designation-catalog/import", authenticate, async (req, res) => {
  if (!canManageDesignationCatalog((req as any).user?.role)) {
    return res.status(403).json({ error: "Only Admin or Master Admin can import the designation catalog." });
  }

  const categories = Array.from(new Set((Array.isArray(req.body?.categories) ? req.body.categories : [])
    .map(textCatalogValue).filter(Boolean)));
  const designations = (Array.isArray(req.body?.designations) ? req.body.designations : [])
    .map((item: any) => ({ name: textCatalogValue(item?.name), roleNature: textCatalogValue(item?.roleNature) }))
    .filter((item: any) => item.name);
  const mappings = (Array.isArray(req.body?.mappings) ? req.body.mappings : [])
    .map((item: any) => ({ category: textCatalogValue(item?.category), designation: textCatalogValue(item?.designation) }))
    .filter((item: any) => item.category && item.designation);

  if (categories.length === 0 || designations.length === 0 || mappings.length === 0) {
    return res.status(400).json({ error: "The personnel designation workbook must provide functional categories, designations, and category-to-designation mappings." });
  }
  if (categories.length > 500 || designations.length > 5000 || mappings.length > 10000) {
    return res.status(400).json({ error: "The designation import exceeds the permitted workbook size." });
  }

  try {
    const result = await db.transaction(async (transactionDb) => {
      const insertCategory = transactionDb.prepare("INSERT INTO functional_categories (category_name, status) VALUES (?, 'Active') ON CONFLICT(category_name) DO UPDATE SET status = 'Active'");
      const insertDesignation = transactionDb.prepare("INSERT INTO personnel_designations (designation_name, role_nature, status) VALUES (?, ?, 'Active') ON CONFLICT(designation_name) DO UPDATE SET role_nature = EXCLUDED.role_nature, status = 'Active'");
      for (const category of categories) await insertCategory.run(category);
      for (const designation of designations) await insertDesignation.run(designation.name, designation.roleNature || null);

      const categoryRows = await transactionDb.prepare("SELECT id, category_name FROM functional_categories").all() as any[];
      const designationRows = await transactionDb.prepare("SELECT id, designation_name FROM personnel_designations").all() as any[];
      const categoryByName = new Map(categoryRows.map(row => [textCatalogValue(row.category_name).toLowerCase(), row.id]));
      const designationByName = new Map(designationRows.map(row => [textCatalogValue(row.designation_name).toLowerCase(), row.id]));
      const insertMapping = transactionDb.prepare("INSERT INTO designation_category_mappings (designation_id, functional_category_id, status, is_primary) VALUES (?, ?, 'Active', 0) ON CONFLICT(designation_id, functional_category_id) DO UPDATE SET status = 'Active'");
      let importedMappings = 0;
      for (const mapping of mappings) {
        const categoryId = categoryByName.get(mapping.category.toLowerCase());
        const designationId = designationByName.get(mapping.designation.toLowerCase());
        if (!categoryId || !designationId) continue;
        await insertMapping.run(designationId, categoryId);
        importedMappings += 1;
      }
      return { categories: categories.length, designations: designations.length, mappings: importedMappings };
    });
    bustServerCache("functional_categories");
    bustServerCache("personnel_designations");
    bustServerCache("designation_category_mappings");
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Designation catalog import failed." });
  }
});

app.get("/api/designation_catalog_summary", authenticate, async (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  if (!canManageDesignationCatalog((req as any).user?.role)) {
    return res.status(403).json({ error: "Only Admin or Master Admin can view the designation catalog." });
  }
  try {
    const [categoryCount, designationCount, mappingCount] = await Promise.all([
      db.prepare("SELECT COUNT(*) as total FROM functional_categories").get() as Promise<any>,
      db.prepare("SELECT COUNT(*) as total FROM personnel_designations").get() as Promise<any>,
      db.prepare("SELECT COUNT(*) as total FROM designation_category_mappings").get() as Promise<any>,
    ]);
    return res.json({
      functional_categories: Number(categoryCount?.total || 0),
      personnel_designations: Number(designationCount?.total || 0),
      designation_category_mappings: Number(mappingCount?.total || 0),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Unable to load designation catalog totals." });
  }
});

// One request keeps the room hierarchy together and avoids four simultaneous
// serverless cold starts competing for database sessions.
app.get("/api/room-locations", authenticate, async (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  try {
    const campuses = await db.prepare("SELECT * FROM campuses").all();
    const buildings = await db.prepare("SELECT * FROM buildings").all();
    const blocks = await db.prepare("SELECT * FROM blocks").all();
    const floors = await db.prepare("SELECT * FROM floors").all();
    return res.json({ campuses, buildings, blocks, floors });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Unable to load room locations." });
  }
});

// Multi-room requests share a reference, but each booking remains an independent
// workflow item so that assignment and approval never affect its siblings.
app.post("/api/additional-room-requests", authenticate, async (req: any, res) => {
  try {
    await ensureBookingColumnsReady();
    const body = req.body || {};
    const actor = req.user;
    const departmentId = Number(body.department_id);
    const eventName = body.event_name?.toString().trim() || "";
    const dates = Array.isArray(body.dates) ? body.dates : [];
    const requirements = Array.isArray(body.requirements) ? body.requirements : [];
    const startTime = body.start_time?.toString().trim() || "";
    const endTime = body.end_time?.toString().trim() || "";
    if (!eventName || !Number.isSafeInteger(departmentId) || departmentId < 1 || !dates.length || !requirements.length) return res.status(400).json({ error: "Event, department, dates and at least one room requirement are required." });
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || startTime >= endTime) return res.status(400).json({ error: "Select a valid start and end time." });
    if (dates.length > 90 || new Set(dates).size !== dates.length || dates.some((date: any) => {
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return true;
      const parsed = new Date(`${date}T00:00:00Z`);
      return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || isPastDateTime(date, startTime);
    })) return res.status(400).json({ error: "Select valid, distinct future dates." });
    const department = await db.prepare("SELECT id FROM departments WHERE id = ?").get(departmentId);
    if (!department) return res.status(400).json({ error: "Please select a valid department." });
    const accessibleDepartments = await getScopedDepartmentIdsForUser(actor);
    if (accessibleDepartments && !accessibleDepartments.includes(String(departmentId))) return res.status(403).json({ error: "You cannot submit a request for this department." });
    const allowedTypes = ["Classroom", "Smart Classroom", "Seminar Hall", "Auditorium", "Mini Auditorium"];
    const normalized = requirements.map((item: any) => ({
      room_type: normalizeRoomTypeValue(item?.room_type),
      quantity: Number(item?.quantity),
      required_capacity: item?.required_capacity === '' || item?.required_capacity == null ? null : Number(item.required_capacity),
      preferred_building: item?.preferred_building?.toString().trim() || '',
      equipment_required: item?.equipment_required?.toString().trim() || '',
    }));
    if (normalized.some((item: any) => !allowedTypes.includes(item.room_type) || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 20 || hasInvalidOptionalCapacity(item.required_capacity))) return res.status(400).json({ error: "Choose a valid room type, quantity and optional capacity for every requirement." });
    if (normalized.reduce((sum: number, item: any) => sum + item.quantity, 0) * dates.length > 100) return res.status(400).json({ error: "A request can contain at most 100 room and date items." });
    const purposeType = normalizeBookingPurposeType(body.purpose_type);
    const policyByDate = new Map<string, any>();
    for (const date of dates) {
      const policy = await getBookingTimingPolicyDetails({ date, start_time: startTime, end_time: endTime, department_id: departmentId, purpose_type: purposeType });
      if (policy.purposeType === "Academic Regular" && policy.slots.length && !policy.matchesWindow) return res.status(400).json({ error: "Academic Regular bookings must match the active department timing-profile slot window exactly." });
      policyByDate.set(date, policy);
    }
    const requestToken = body.request_token?.toString().trim() || randomUUID();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestToken)) return res.status(400).json({ error: 'Invalid request token.' });
    const multiRequestId = `MULTI-${actor.id}-${requestToken}`;
    const existing = await db.prepare('SELECT * FROM bookings WHERE multi_request_id = ? AND requester_user_id = ? ORDER BY id').all(multiRequestId, actor.id) as any[];
    if (existing.length) return res.json({ multi_request_id: multiRequestId, items: existing });
    const created = await db.transaction(async tx => {
      const items: any[] = [];
      for (const date of dates) for (const requirement of normalized) for (let i = 0; i < requirement.quantity; i++) {
        const requestId = `${multiRequestId}-${items.length + 1}`;
        const record = { request_id: requestId, multi_request_id: multiRequestId, faculty_name: actor.name || "Unknown", requester_user_id: actor.id, department_id: departmentId, event_name: eventName, room_type: requirement.room_type, room_id: null, required_capacity: requirement.required_capacity, preferred_building: requirement.preferred_building, equipment_required: requirement.equipment_required, purpose: body.purpose?.toString().trim() || '', notes: body.notes?.toString().trim() || '', date, start_time: startTime, end_time: endTime, status: 'Pending', purpose_type: purposeType, timing_override: policyByDate.get(date).timingOverride, request_type: 'Additional Room' };
        const columns = Object.keys(record);
        const result = await tx.prepare(`INSERT INTO bookings (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).run(...Object.values(record));
        items.push({ id: result.lastInsertRowid, ...record });
      }
      return items;
    });
    bustServerCache('bookings');
    let warning = '';
    try {
      for (const item of created) await createBookingActivityLog(item, { name: actor.name, role: actor.role }, { actionType: 'created', title: 'Request submitted', message: `${actor.name || 'A user'} requested ${item.room_type} on ${item.date} from ${startTime} to ${endTime}.`, statusTo: 'Pending' });
      await createRequesterNotification(created[0], 'Room request submitted', `${eventName}: ${created.length} room requirement(s) submitted for approval.`);
      await notifyBookingAuthorities(created[0], 'New room request', `${actor.name || 'A user'} requested ${created.length} room requirement(s) for ${eventName}.`);
    } catch (error) { console.error('Multi-room request saved but notification follow-up failed:', error); warning = 'Request saved, but activity or notifications could not be updated.'; }
    return res.json({ multi_request_id: multiRequestId, items: created, ...(warning ? { warning } : {}) });
  } catch (error: any) {
    return res.status(400).json({ error: error.message || 'Could not submit room requirements.' });
  }
});

const createCrudRoutes = (tableName: string, idField: string = "id") => {
  app.get(`/api/${tableName}`, authenticate, async (req, res) => {
    try {
      if (DESIGNATION_CATALOG_TABLES.has(tableName) && !canManageDesignationCatalog((req as any).user?.role)) {
        return res.status(403).json({ error: "Only Admin or Master Admin can view the designation catalog." });
      }
      if (DESIGNATION_CATALOG_TABLES.has(tableName)) {
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
      }
      const wantsPagination = SERVER_PAGINATION_TABLES.has(tableName) && req.query.paginate?.toString() === "1";
      const wantsServerQuery = SERVER_PAGINATION_TABLES.has(tableName) && (
        wantsPagination ||
        !!req.query.q?.toString().trim() ||
        !!req.query.sortKey?.toString().trim()
      );
      const requestedSearch = req.query.q?.toString().trim() || "";
      const requestedSortKey = req.query.sortKey?.toString().trim() || "";
      const requestedSortDir = normalizeImportMatchValue(req.query.sortDir) === "desc" ? "desc" : "asc";
      const requestedPage = Math.max(parseInt(req.query.page?.toString() || "1", 10) || 1, 1);
      const requestedPageSize = Math.min(Math.max(parseInt(req.query.pageSize?.toString() || "50", 10) || 50, 1), 200);
      const searchFields = (req.query.searchFields?.toString() || "")
        .split(",")
        .map(field => field.trim())
        .filter(Boolean);

      if (tableName === "users") {
        const users = await db.prepare(`SELECT * FROM users`).all() as any[];
        const enrichedUsers = await Promise.all(users.map(async (user: any) => {
          const schoolContext = await buildUserSchoolContext(user);
          const context = await buildUserDepartmentContext(user);
          return {
            ...user,
            school: schoolContext.primarySchoolName || user.school || null,
            primary_school_id: schoolContext.primarySchoolId,
            primary_school: schoolContext.primarySchoolName,
            assigned_school_ids: schoolContext.assignedSchoolIds.join(","),
            assigned_schools: schoolContext.assignedSchoolNames.join(", "),
            department: context.primaryDepartmentName || user.department || null,
            primary_department_id: context.primaryDepartmentId,
            primary_department: context.primaryDepartmentName,
            assigned_department_ids: context.assignedDepartmentIds.join(","),
            assigned_departments: context.assignedDepartmentNames.join(", "),
          };
        }));
        return res.json(enrichedUsers);
      }

      if (tableName === "bookings") {
        const bookingRows = await db.prepare(`
          SELECT bk.*, r.room_number, r.room_type AS assigned_room_type, d.name as department_name
          FROM bookings bk
          LEFT JOIN rooms r ON bk.room_id = r.id
          LEFT JOIN departments d ON bk.department_id = d.id
        `).all();
        const bookings = (bookingRows as any[]).map(booking => ({ ...booking, date: assignmentCalendarDate(booking.date) || null }));
        const user = (req as any).user;
        if (isDecisionRole(user.role)) return res.json(applyBookingQueryFilters(bookings as any[], req.query));
        if (user.role === "Dean") {
          const accessibleSchoolIds = Array.from(getAccessibleSchoolIdSet(user));
          const scope = accessibleSchoolIds.length > 0
            ? await db.prepare(`
                SELECT id
                FROM departments
                WHERE school_id IN (${accessibleSchoolIds.map(() => "?").join(", ")})
              `).all(...accessibleSchoolIds).then((departments: any[]) => ({
                departmentIdsInSchool: departments
                  .map((item: any) => item?.id?.toString())
                  .filter(Boolean),
              }))
            : user.school
              ? await getSchoolRecordByName(user.school).then(async (school) => {
                  if (!school) return { departmentIdsInSchool: [] as string[] };
                const siblingDepartments = await db.prepare(`SELECT id FROM departments WHERE school_id = ?`).all(school.id) as any[];
                return {
                  departmentIdsInSchool: siblingDepartments
                    .map((item: any) => item?.id?.toString())
                    .filter(Boolean),
                };
              })
              : await getDepartmentScopeByName(user.department);
          if (scope.departmentIdsInSchool.length > 0) {
            const allowedDepartmentIds = new Set(scope.departmentIdsInSchool);
            return res.json(applyBookingQueryFilters(bookings.filter((booking: any) =>
              isBookingRequester(booking, user) ||
              (booking.department_id != null && allowedDepartmentIds.has(booking.department_id.toString()))
            ), req.query));
          }
          return res.json(applyBookingQueryFilters(bookings.filter((booking: any) => isBookingRequester(booking, user)), req.query));
        }
        if (user.role === "HOD") {
          const accessibleDepartmentIds = getAccessibleDepartmentIdSet(user);
          return res.json(applyBookingQueryFilters(bookings.filter((booking: any) =>
            isBookingRequester(booking, user)
            || (booking?.department_id != null && accessibleDepartmentIds.has(booking.department_id.toString()))
            || (!!user.department && booking.department_name === user.department)
          ), req.query));
        }
        return res.json(applyBookingQueryFilters(bookings.filter((booking: any) => isBookingRequester(booking, user)), req.query));
      }

      if (tableName === "batch_room_allocations") {
        await maybeSyncBatchAllocationStatuses();
      }

      if (wantsServerQuery) {
        if (tableName === "designation_category_mappings") {
          const mappingValues: any[] = [];
          const mappingWhereClauses: string[] = [];
          if (requestedSearch) {
            const searchValue = `%${requestedSearch.toLowerCase()}%`;
            mappingWhereClauses.push(`(
              LOWER(CAST(pd.designation_name AS TEXT)) LIKE ?
              OR LOWER(CAST(fc.category_name AS TEXT)) LIKE ?
              OR LOWER(CAST(COALESCE(dcm.status, '') AS TEXT)) LIKE ?
            )`);
            mappingValues.push(searchValue, searchValue, searchValue);
          }
          const mappingWhereSql = mappingWhereClauses.length ? `WHERE ${mappingWhereClauses.join(" AND ")}` : "";
          const mappingSortColumns: Record<string, string> = {
            designation_name: "pd.designation_name",
            functional_category_name: "fc.category_name",
            status: "dcm.status",
            is_primary: "dcm.is_primary",
            id: "dcm.id",
          };
          const mappingSortColumn = mappingSortColumns[requestedSortKey] || "pd.designation_name";
          const totalRow = await db.prepare(`
            SELECT COUNT(*) as total
            FROM designation_category_mappings dcm
            INNER JOIN personnel_designations pd ON pd.id = dcm.designation_id
            INNER JOIN functional_categories fc ON fc.id = dcm.functional_category_id
            ${mappingWhereSql}
          `).get(...mappingValues) as any;
          const mappingItems = await db.prepare(`
            SELECT dcm.*, pd.designation_name, fc.category_name AS functional_category_name
            FROM designation_category_mappings dcm
            INNER JOIN personnel_designations pd ON pd.id = dcm.designation_id
            INNER JOIN functional_categories fc ON fc.id = dcm.functional_category_id
            ${mappingWhereSql}
            ORDER BY ${mappingSortColumn} ${requestedSortDir.toUpperCase()}, dcm.id ASC
            LIMIT ? OFFSET ?
          `).all(...mappingValues, requestedPageSize, (requestedPage - 1) * requestedPageSize) as any[];
          return res.json({
            items: mappingItems,
            total: Number(totalRow?.total || 0),
            page: requestedPage,
            pageSize: requestedPageSize,
          });
        }
        const rawColumns = db.dialect === "postgres"
          ? (await db.prepare(`SELECT column_name as name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ?`).all(tableName) as any[])
          : (await db.prepare(`PRAGMA table_info(${tableName})`).all() as any[]);
        const tableColumns = rawColumns.map((column: any) => column?.name?.toString()).filter(Boolean);
        const allowedSearchFields = (searchFields.length > 0 ? searchFields : tableColumns)
          .filter(field => tableColumns.includes(field));
        const sortKey = tableColumns.includes(requestedSortKey) ? requestedSortKey : (tableColumns.includes("id") ? "id" : tableColumns[0]);

        if (tableName === "schedules") {
          let scheduleItems = await db.prepare(`SELECT * FROM ${tableName}`).all() as any[];
          scheduleItems = deduplicateSchedules(await backfillMissingScheduleCodes(scheduleItems as any[])).kept;
          const requestedDate = normalizeIsoDate(req.query.date);
          if (requestedDate) {
            scheduleItems = await filterSchedulesByAcademicCalendar(scheduleItems, requestedDate);
          }
          const scheduleDepartmentId = req.query.department_id?.toString() || "";
          const scheduleProgram = req.query.program?.toString().trim() || "";
          const scheduleYear = req.query.year?.toString().trim() || "";
          const scheduleSpecialization = req.query.specialization?.toString().trim() || "";
          const scheduleRoomId = req.query.room_id?.toString() || "";
          const scheduleDay = req.query.day_of_week?.toString().trim() || "";
          const scheduleCampusId = req.query.campus_id?.toString() || "";
          const scheduleBuildingId = req.query.building_id?.toString() || "";
          const scheduleBlockId = req.query.block_id?.toString() || "";
          const scheduleFloorId = req.query.floor_id?.toString() || "";
          if (
            scheduleDepartmentId || scheduleProgram || scheduleYear || scheduleSpecialization ||
            scheduleRoomId || scheduleDay || scheduleCampusId || scheduleBuildingId || scheduleBlockId || scheduleFloorId
          ) {
            const rooms = await db.prepare("SELECT id, floor_id FROM rooms").all() as any[];
            const floors = await db.prepare("SELECT id, block_id FROM floors").all() as any[];
            const blocks = await db.prepare("SELECT id, building_id FROM blocks").all() as any[];
            const buildings = await db.prepare("SELECT id, campus_id FROM buildings").all() as any[];
            const roomById = new Map(rooms.map(room => [room.id?.toString(), room]));
            const floorById = new Map(floors.map(floor => [floor.id?.toString(), floor]));
            const blockById = new Map(blocks.map(block => [block.id?.toString(), block]));
            const buildingById = new Map(buildings.map(building => [building.id?.toString(), building]));

            scheduleItems = scheduleItems.filter((schedule: any) => {
              if (scheduleDepartmentId && !idsEqual(schedule?.department_id, scheduleDepartmentId)) return false;
              if (scheduleProgram && normalizeScheduleProgramValue(schedule?.program) !== normalizeScheduleProgramValue(scheduleProgram)) return false;
              if (scheduleYear) {
                const yearLabel = getYearDisplayLabel(schedule?.year_of_study, schedule?.semester);
                if (yearLabel !== scheduleYear) return false;
              }
              if (scheduleSpecialization && normalizeImportMatchValue(schedule?.specialization) !== normalizeImportMatchValue(scheduleSpecialization)) return false;
              if (scheduleRoomId && !idsEqual(schedule?.room_id, scheduleRoomId)) return false;
              if (scheduleDay && normalizeImportMatchValue(schedule?.day_of_week) !== normalizeImportMatchValue(scheduleDay)) return false;
              if (scheduleCampusId || scheduleBuildingId || scheduleBlockId || scheduleFloorId) {
                const room = roomById.get(schedule?.room_id?.toString());
                const floor = floorById.get(room?.floor_id?.toString());
                const block = blockById.get(floor?.block_id?.toString());
                const building = buildingById.get(block?.building_id?.toString());
                if (scheduleCampusId && !idsEqual(building?.campus_id, scheduleCampusId)) return false;
                if (scheduleBuildingId && !idsEqual(building?.id, scheduleBuildingId)) return false;
                if (scheduleBlockId && !idsEqual(block?.id, scheduleBlockId)) return false;
                if (scheduleFloorId && !idsEqual(floor?.id, scheduleFloorId)) return false;
              }
              return true;
            });
          }
          if (requestedSearch && allowedSearchFields.length > 0) {
            const normalizedSearch = requestedSearch.toLowerCase();
            scheduleItems = scheduleItems.filter((item: any) =>
              allowedSearchFields.some(field =>
                item?.[field] != null && item[field].toString().toLowerCase().includes(normalizedSearch)
              )
            );
          }
          if (sortKey === "day_of_week") {
            scheduleItems = scheduleItems.slice().sort((left: any, right: any) => {
              const dayCompare = (scheduleDayOrder.get(normalizeImportMatchValue(left?.day_of_week)) ?? Number.MAX_SAFE_INTEGER) -
                (scheduleDayOrder.get(normalizeImportMatchValue(right?.day_of_week)) ?? Number.MAX_SAFE_INTEGER);
              if (dayCompare !== 0) {
                return requestedSortDir === "desc" ? -dayCompare : dayCompare;
              }
              const startCompare = parseScheduleTimeToMinutes(left?.start_time) - parseScheduleTimeToMinutes(right?.start_time);
              if (startCompare !== 0) {
                return requestedSortDir === "desc" ? -startCompare : startCompare;
              }
              return compareServerSortValues(left?.schedule_code || left?.schedule_id, right?.schedule_code || right?.schedule_id);
            });
          } else if (sortKey) {
            scheduleItems = scheduleItems.slice().sort((left: any, right: any) => {
              const comparison = compareServerSortValues(left?.[sortKey], right?.[sortKey]);
              return requestedSortDir === "desc" ? -comparison : comparison;
            });
          }
          if (!wantsPagination) {
            return res.json(scheduleItems);
          }
          const total = scheduleItems.length;
          const startIndex = (requestedPage - 1) * requestedPageSize;
          return res.json({
            items: scheduleItems.slice(startIndex, startIndex + requestedPageSize),
            total,
            page: requestedPage,
            pageSize: requestedPageSize,
          });
        }

        if (tableName === "batch_room_allocations") {
          let allocationItems = await db.prepare(`SELECT * FROM ${tableName}`).all() as any[];
          const schoolId = req.query.school_id?.toString() || "";
          const departmentId = req.query.department_id?.toString() || "";
          const status = req.query.status?.toString().trim() || "";
          if (schoolId || departmentId || status) {
            allocationItems = allocationItems.filter((item: any) => {
              const computedStatus = deriveBatchAllocationStatus(
                normalizeIsoDate(item?.start_date),
                normalizeIsoDate(item?.end_date),
                item?.status,
              );
              if (schoolId && !idsEqual(item?.school_id, schoolId)) return false;
              if (departmentId && !idsEqual(item?.department_id, departmentId)) return false;
              if (status && computedStatus !== status) return false;
              return true;
            });
          }
          if (requestedSearch && allowedSearchFields.length > 0) {
            const normalizedSearch = requestedSearch.toLowerCase();
            allocationItems = allocationItems.filter((item: any) =>
              allowedSearchFields.some(field =>
                item?.[field] != null && item[field].toString().toLowerCase().includes(normalizedSearch)
              )
            );
          }
          if (sortKey) {
            allocationItems = allocationItems.slice().sort((left: any, right: any) => {
              const comparison = compareServerSortValues(left?.[sortKey], right?.[sortKey]);
              return requestedSortDir === "desc" ? -comparison : comparison;
            });
          }
          if (!wantsPagination) {
            return res.json(allocationItems);
          }
          const total = allocationItems.length;
          const startIndex = (requestedPage - 1) * requestedPageSize;
          return res.json({
            items: allocationItems.slice(startIndex, startIndex + requestedPageSize),
            total,
            page: requestedPage,
            pageSize: requestedPageSize,
          });
        }

        if (tableName === "department_allocations") {
          let allocationItems = await db.prepare(`SELECT * FROM ${tableName}`).all() as any[];
          if (normalizeRoleLabel((req as any).user?.role) === "HOD") {
            const accessibleDepartmentIds = getAccessibleDepartmentIdSet((req as any).user);
            allocationItems = allocationItems.filter((item: any) =>
              item?.department_id != null && accessibleDepartmentIds.has(item.department_id.toString())
            );
          }
          const schoolId = req.query.school_id?.toString() || "";
          const departmentId = req.query.department_id?.toString() || "";
          const semester = req.query.semester?.toString().trim() || "";
          if (schoolId || departmentId || semester) {
            allocationItems = allocationItems.filter((item: any) => {
              if (schoolId && !idsEqual(item?.school_id, schoolId)) return false;
              if (departmentId && !idsEqual(item?.department_id, departmentId)) return false;
              if (semester && item?.semester?.toString() !== semester) return false;
              return true;
            });
          }
          if (requestedSearch && allowedSearchFields.length > 0) {
            const normalizedSearch = requestedSearch.toLowerCase();
            allocationItems = allocationItems.filter((item: any) =>
              allowedSearchFields.some(field =>
                item?.[field] != null && item[field].toString().toLowerCase().includes(normalizedSearch)
              )
            );
          }
          if (sortKey) {
            allocationItems = allocationItems.slice().sort((left: any, right: any) => {
              const comparison = compareServerSortValues(left?.[sortKey], right?.[sortKey]);
              return requestedSortDir === "desc" ? -comparison : comparison;
            });
          }
          if (!wantsPagination) {
            return res.json(allocationItems);
          }
          const total = allocationItems.length;
          const startIndex = (requestedPage - 1) * requestedPageSize;
          return res.json({
            items: allocationItems.slice(startIndex, startIndex + requestedPageSize),
            total,
            page: requestedPage,
            pageSize: requestedPageSize,
          });
        }

        if (tableName === "hod_room_allocations") {
          let allocationItems = await db.prepare(`SELECT * FROM ${tableName}`).all() as any[];
          if (normalizeRoleLabel((req as any).user?.role) === "HOD") {
            allocationItems = allocationItems.filter((item: any) => idsEqual(item?.hod_user_id, (req as any).user?.id));
          }
          const schoolId = req.query.school_id?.toString() || "";
          const hodUserId = req.query.hod_user_id?.toString() || "";
          const semester = req.query.semester?.toString().trim() || "";
          if (schoolId || hodUserId || semester) {
            allocationItems = allocationItems.filter((item: any) => {
              if (schoolId && !idsEqual(item?.school_id, schoolId)) return false;
              if (hodUserId && !idsEqual(item?.hod_user_id, hodUserId)) return false;
              if (semester && item?.semester?.toString() !== semester) return false;
              return true;
            });
          }
          if (requestedSearch && allowedSearchFields.length > 0) {
            const normalizedSearch = requestedSearch.toLowerCase();
            allocationItems = allocationItems.filter((item: any) =>
              allowedSearchFields.some(field =>
                item?.[field] != null && item[field].toString().toLowerCase().includes(normalizedSearch)
              )
            );
          }
          if (sortKey) {
            allocationItems = allocationItems.slice().sort((left: any, right: any) => {
              const comparison = compareServerSortValues(left?.[sortKey], right?.[sortKey]);
              return requestedSortDir === "desc" ? -comparison : comparison;
            });
          }
          if (!wantsPagination) {
            return res.json(allocationItems);
          }
          const total = allocationItems.length;
          const startIndex = (requestedPage - 1) * requestedPageSize;
          return res.json({
            items: allocationItems.slice(startIndex, startIndex + requestedPageSize),
            total,
            page: requestedPage,
            pageSize: requestedPageSize,
          });
        }

        if (tableName === "rooms") {
          let roomItems = await db.prepare(`SELECT * FROM ${tableName}`).all() as any[];
          const campusId = req.query.campus_id?.toString() || "";
          const buildingId = req.query.building_id?.toString() || "";
          const blockId = req.query.block_id?.toString() || "";
          const floorId = req.query.floor_id?.toString() || "";
          if (campusId || buildingId || blockId || floorId) {
            const floors = await db.prepare("SELECT id, block_id FROM floors").all() as any[];
            const blocks = await db.prepare("SELECT id, building_id FROM blocks").all() as any[];
            const buildings = await db.prepare("SELECT id, campus_id FROM buildings").all() as any[];
            const floorById = new Map(floors.map(floor => [floor.id?.toString(), floor]));
            const blockById = new Map(blocks.map(block => [block.id?.toString(), block]));
            const buildingById = new Map(buildings.map(building => [building.id?.toString(), building]));

            roomItems = roomItems.filter((item: any) => {
              const floor = floorById.get(item?.floor_id?.toString());
              const block = blockById.get(floor?.block_id?.toString());
              const building = buildingById.get(block?.building_id?.toString());
              if (campusId && !idsEqual(building?.campus_id, campusId)) return false;
              if (buildingId && !idsEqual(building?.id, buildingId)) return false;
              if (blockId && !idsEqual(block?.id, blockId)) return false;
              if (floorId && !idsEqual(floor?.id, floorId)) return false;
              return true;
            });
          }
          if (requestedSearch && allowedSearchFields.length > 0) {
            const normalizedSearch = requestedSearch.toLowerCase();
            roomItems = roomItems.filter((item: any) =>
              allowedSearchFields.some(field =>
                item?.[field] != null && item[field].toString().toLowerCase().includes(normalizedSearch)
              )
            );
          }
          if (sortKey) {
            roomItems = roomItems.slice().sort((left: any, right: any) => {
              const comparison = compareServerSortValues(left?.[sortKey], right?.[sortKey]);
              return requestedSortDir === "desc" ? -comparison : comparison;
            });
          }
          if (!wantsPagination) {
            return res.json(roomItems);
          }
          const total = roomItems.length;
          const startIndex = (requestedPage - 1) * requestedPageSize;
          return res.json({
            items: roomItems.slice(startIndex, startIndex + requestedPageSize),
            total,
            page: requestedPage,
            pageSize: requestedPageSize,
          });
        }

        if (tableName === "users") {
          const policy = getUserManagementPolicy((req as any).user);
          if (!policy) {
            return res.status(403).json({ error: "You do not have permission to view users." });
          }
          const allUsers = await db.prepare(`SELECT * FROM ${tableName}`).all() as any[];
          const hydratedUsers = await Promise.all(allUsers.map((user: any) => buildUserManagementRow(user)));
          const visibleUsers = [];
          for (const userRow of hydratedUsers) {
            if (await canActorManageExistingUser((req as any).user, userRow)) {
              visibleUsers.push(userRow);
            }
          }
          let filteredUsers = visibleUsers;
          if (requestedSearch && allowedSearchFields.length > 0) {
            const normalizedSearch = requestedSearch.toLowerCase();
            filteredUsers = filteredUsers.filter((item: any) =>
              allowedSearchFields.some(field =>
                item?.[field] != null && item[field].toString().toLowerCase().includes(normalizedSearch)
              )
            );
          }
          if (sortKey) {
            filteredUsers = filteredUsers.slice().sort((left: any, right: any) => {
              const comparison = compareServerSortValues(left?.[sortKey], right?.[sortKey]);
              return requestedSortDir === "desc" ? -comparison : comparison;
            });
          }
          if (!wantsPagination) {
            return res.json(filteredUsers);
          }
          const total = filteredUsers.length;
          const startIndex = (requestedPage - 1) * requestedPageSize;
          return res.json({
            items: filteredUsers.slice(startIndex, startIndex + requestedPageSize),
            total,
            page: requestedPage,
            pageSize: requestedPageSize,
          });
        }

        const whereClauses: string[] = [];
        const values: any[] = [];
        if (requestedSearch && allowedSearchFields.length > 0) {
          const searchClause = allowedSearchFields
            .map(field => `LOWER(CAST(${field} AS TEXT)) LIKE ?`)
            .join(" OR ");
          whereClauses.push(`(${searchClause})`);
          const searchValue = `%${requestedSearch.toLowerCase()}%`;
          allowedSearchFields.forEach(() => values.push(searchValue));
        }
        const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
        const countRow = await db.prepare(`SELECT COUNT(*) as total FROM ${tableName} ${whereSql}`).get(...values) as any;
        const total = Number(countRow?.total || 0);
        let items = await db.prepare(`
          SELECT * FROM ${tableName}
          ${whereSql}
          ORDER BY ${sortKey} ${requestedSortDir.toUpperCase()}
          LIMIT ? OFFSET ?
        `).all(...values, requestedPageSize, (requestedPage - 1) * requestedPageSize) as any[];
        if (tableName === "space_assignments") items = items.map((item: any) => ({ ...item, start_date: assignmentCalendarDate(item.start_date) || null, end_date: assignmentCalendarDate(item.end_date) || null }));
        if (!wantsPagination) {
          return res.json(items);
        }
        return res.json({
          items,
          total,
          page: requestedPage,
          pageSize: requestedPageSize,
        });
      }

      // Serve from in-memory cache when available (30 s TTL, busted on writes).
      if (CACHEABLE_SERVER_TABLES.has(tableName) && !req.query.date) {
        const cached = getFromServerCache(tableName);
        if (cached) return res.json(cached);
      }
      const items = await db.prepare(`SELECT * FROM ${tableName}`).all();
      if (tableName === "space_assignments") return res.json((items as any[]).map((item: any) => ({ ...item, start_date: assignmentCalendarDate(item.start_date) || null, end_date: assignmentCalendarDate(item.end_date) || null })));
      if (tableName === "schedules") {
        const hydratedItems = await backfillMissingScheduleCodes(items as any[]);
        const deduplicatedItems = deduplicateSchedules(hydratedItems as any[]).kept;
        const requestedDate = normalizeIsoDate(req.query.date);
        if (requestedDate) {
          return res.json(await filterSchedulesByAcademicCalendar(deduplicatedItems, requestedDate));
        }
        setInServerCache("schedules", deduplicatedItems);
        return res.json(deduplicatedItems);
      }
      if (tableName === "users") {
        const policy = getUserManagementPolicy((req as any).user);
        if (!policy) {
          return res.status(403).json({ error: "You do not have permission to view users." });
        }
        const hydratedUsers = await Promise.all((items as any[]).map((user: any) => buildUserManagementRow(user)));
        const visibleUsers = [];
        for (const userRow of hydratedUsers) {
          if (await canActorManageExistingUser((req as any).user, userRow)) {
            visibleUsers.push(userRow);
          }
        }
        return res.json(visibleUsers);
      }
      if (CACHEABLE_SERVER_TABLES.has(tableName)) setInServerCache(tableName, items);
      res.json(items);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post(`/api/${tableName}/import-bulk`, authenticate, async (req, res) => {
    if (!BULK_IMPORT_SUPPORTED_TABLES.has(tableName)) {
      return res.status(404).json({ error: "Bulk import is not supported for this module." });
    }
    if (tableName === "users" && !isAdminRole((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage users and passwords." });
    }
    if (tableName === "officials" && !canManageOfficialResponsibilities((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can import Official Directory records." });
    }
    if (tableName === "custom_roles" && !canManageRoleCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage the role catalog." });
    }
    if (tableName === "hod_room_allocations" && !canManageHodRoomAllocations((req as any).user?.role)) {
      return res.status(403).json({ error: "You do not have permission to import HOD room allocations." });
    }

    try {
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
      if (entries.length === 0) {
        return res.json({ results: [] });
      }

      const results = await db.transaction(async (transactionDb) => {
        const records = await transactionDb.prepare(`SELECT * FROM ${tableName}`).all() as any[];
        const importContext = createBulkImportContext(tableName, records);
        const scopedPersistBulkImportRecord = async (payload: any, existingItem?: any, context?: BulkImportContext) => {
          const providedUserPassword = tableName === "users"
            ? payload?.password?.toString().trim() || ""
            : "";
          const normalizedPayload = await normalizeBulkImportPayload(
            tableName,
            payload,
            existingItem,
            context,
            transactionDb,
          );
          const userAssignmentPayload = tableName === "users"
            ? {
                assigned_schools: normalizedPayload.assigned_schools,
                assigned_school_ids: normalizedPayload.assigned_school_ids,
                primary_school_id: normalizedPayload.primary_school_id,
                primary_school: normalizedPayload.primary_school,
                school: normalizedPayload.school,
                assigned_departments: normalizedPayload.assigned_departments,
                assigned_department_ids: normalizedPayload.assigned_department_ids,
                primary_department_id: normalizedPayload.primary_department_id,
                primary_department: normalizedPayload.primary_department,
                department: normalizedPayload.department,
              }
            : null;
          if (tableName === "users") {
            delete normalizedPayload.assigned_schools;
            delete normalizedPayload.assigned_school_ids;
            delete normalizedPayload.primary_school_id;
            delete normalizedPayload.primary_school;
            delete normalizedPayload.assigned_departments;
            delete normalizedPayload.assigned_department_ids;
            delete normalizedPayload.primary_department_id;
            delete normalizedPayload.primary_department;
            if (!providedUserPassword && existingItem?.id) {
              delete normalizedPayload.password;
            }
          }
          await validateBulkImportPayload(tableName, normalizedPayload, existingItem, context);

          const fields = Object.keys(normalizedPayload);
          if (fields.length === 0) {
            throw new Error("Import payload is empty.");
          }

          if (existingItem?.id) {
            const setClause = fields.map(field => `${field} = ?`).join(", ");
            const values = [...Object.values(normalizedPayload), existingItem.id];
            if (tableName === "users" && normalizedPayload.password) {
              const passwordIndex = fields.indexOf("password");
              values[passwordIndex] = bcrypt.hashSync(normalizedPayload.password, 10);
            }
            await transactionDb.prepare(`UPDATE ${tableName} SET ${setClause} WHERE id = ?`).run(...values);
            if (tableName === "users" && userAssignmentPayload) {
              await syncUserSchoolAssignments(existingItem.id, userAssignmentPayload);
              await syncUserDepartmentAssignments(existingItem.id, userAssignmentPayload);
            }
            return { ...existingItem, ...normalizedPayload, id: existingItem.id, __importAction: "updated" as const };
          }

          const placeholders = fields.map(() => "?").join(", ");
          const values = [...Object.values(normalizedPayload)];
          if (tableName === "users" && normalizedPayload.password) {
            const passwordIndex = fields.indexOf("password");
            values[passwordIndex] = bcrypt.hashSync(normalizedPayload.password, 10);
          }
          const info = await transactionDb.prepare(`INSERT INTO ${tableName} (${fields.join(", ")}) VALUES (${placeholders})`).run(...values);
          if (tableName === "users" && userAssignmentPayload) {
            await syncUserSchoolAssignments(info.lastInsertRowid, userAssignmentPayload);
            await syncUserDepartmentAssignments(info.lastInsertRowid, userAssignmentPayload);
          }
          return { id: info.lastInsertRowid, ...normalizedPayload, __importAction: "created" as const };
        };

        const transactionResults: Array<{ ok: boolean; record?: any; action?: "created" | "updated"; error?: string }> = [];
        for (const entry of entries) {
          const payload = entry?.payload ?? entry;
          const uniqueFieldGroups = Array.isArray(entry?.uniqueFieldGroups) ? entry.uniqueFieldGroups : [];

          try {
            const existingItem = findMatchingImportRecord(records, payload, uniqueFieldGroups);
            const savedRecord = await scopedPersistBulkImportRecord(payload, existingItem, importContext);
            const existingIndex = records.findIndex(record => idsEqual(record?.id, savedRecord?.id));
            if (existingIndex >= 0) {
              records[existingIndex] = { ...records[existingIndex], ...savedRecord };
            } else {
              records.push(savedRecord);
            }
            transactionResults.push({
              ok: true,
              record: savedRecord,
              action: savedRecord.__importAction,
            });
          } catch (err: any) {
            transactionResults.push({
              ok: false,
              error: err?.message || "Import failed.",
            });
          }
        }
        return transactionResults;
      });

      bustServerCache(tableName);
      res.json({ results });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post(`/api/${tableName}`, authenticate, async (req, res) => {
    if (tableName === "users" && !getUserManagementPolicy((req as any).user)) {
      return res.status(403).json({ error: "You do not have permission to manage users." });
    }
    if (tableName === "hod_room_allocations" && !canManageHodRoomAllocations((req as any).user?.role)) {
      return res.status(403).json({ error: "You do not have permission to allocate rooms to HOD users." });
    }
    if (tableName === "space_assignments" && !canManageSpaceAssignments((req as any).user?.role)) {
      return res.status(403).json({ error: "You do not have permission to manage official or department space assignments." });
    }
    if (tableName === "custom_roles" && !canManageRoleCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage the role catalog." });
    }
    if (ROOM_CATALOG_TABLES.has(tableName) && !canManageRoomClassificationCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage the room classification catalog." });
    }
    if (DESIGNATION_CATALOG_TABLES.has(tableName) && !canManageDesignationCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage the designation catalog." });
    }
    if (OFFICIAL_RESPONSIBILITY_TABLES.has(tableName) && !canManageOfficialResponsibilities((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage official responsibilities." });
    }
    if (tableName === "official_responsibility_assignments") {
      try {
        req.body = await normalizeOfficialResponsibilityPayload(req.body);
        if (req.body.assignment_kind === "HOD") {
          await assertHodResponsibility(req.body);
        } else {
          await assertNotHodOfficialResponsibility(req.body);
        }
      } catch (error: any) {
        return res.status(400).json({ error: error.message });
      }
    }
    const requestedUserPassword = tableName === "users"
      ? req.body.password?.toString().trim() || ""
      : "";
    if (tableName === "users" && !requestedUserPassword) {
      return res.status(400).json({ error: "A unique temporary password is required when creating a user." });
    }
    if (tableName === "users" && requestedUserPassword.length < 8) {
      return res.status(400).json({ error: "Password / Admin Reset must contain at least 8 characters." });
    }
    if (tableName === "users" && requestedUserPassword) {
      req.body.password = requestedUserPassword;
      req.body.force_password_change = 1;
    }
    if (tableName === "bookings") {
      await ensureBookingColumnsReady();
      if (!req.body.status) {
        req.body.status = "Pending";
      }
    }
    const userAssignmentPayload = tableName === "users"
      ? {
          assigned_schools: req.body.assigned_schools,
          assigned_school_ids: req.body.assigned_school_ids,
          primary_school_id: req.body.primary_school_id,
          primary_school: req.body.primary_school,
          school: req.body.school,
          assigned_departments: req.body.assigned_departments,
          assigned_department_ids: req.body.assigned_department_ids,
          primary_department_id: req.body.primary_department_id,
          primary_department: req.body.primary_department,
          department: req.body.department,
        }
      : null;

    let requestedOfficialId: number | null = null;
    try {
      if (tableName === "users") {
        requestedOfficialId = normalizeRequestedOfficialId(req.body.official_id);
        delete req.body.official_id;
      }
      if (tableName === "users") {
        req.body = await normalizeUserPayload(req.body);
        await assertActorCanManageUserPayload((req as any).user, req.body);
        if (userAssignmentPayload) Object.assign(userAssignmentPayload, {
          assigned_schools: req.body.assigned_schools,
          assigned_school_ids: req.body.assigned_school_ids,
          primary_school_id: req.body.primary_school_id,
          primary_school: req.body.primary_school,
          school: req.body.school,
          assigned_departments: req.body.assigned_departments,
          assigned_department_ids: req.body.assigned_department_ids,
          primary_department_id: req.body.primary_department_id,
          primary_department: req.body.primary_department,
          department: req.body.department,
        });
        delete req.body.assigned_schools;
        delete req.body.assigned_school_ids;
        delete req.body.primary_school_id;
        delete req.body.primary_school;
        delete req.body.assigned_departments;
        delete req.body.assigned_department_ids;
        delete req.body.primary_department_id;
        delete req.body.primary_department;
      }
      if (tableName === "academic_calendars") {
        req.body = await normalizeAcademicCalendarPayload(req.body);
      }
      if (tableName === "department_allocations" || tableName === "hod_room_allocations") {
        req.body = await normalizeAcademicRoomAllocationPayload(tableName, req.body);
      }
      if (tableName === "timing_profiles") {
        req.body = await normalizeTimingProfilePayload(req.body);
      }
      if (tableName === "batch_room_allocations") {
        req.body = await normalizeBatchRoomAllocationPayload(req.body);
      }
      if (tableName === "schedules") {
        req.body = normalizeSchedulePayload(req.body);
      }
      if (tableName === "faculties") {
        req.body = normalizeFacultyPayload(req.body);
      }
      if (tableName === "rooms") {
        req.body = normalizeRoomPayload(req.body);
      }
      if (tableName === "cameras") {
        req.body = normalizeCameraPayload(req.body);
      }
      if (tableName === "space_assignments") {
        req.body = await normalizeSpaceAssignmentPayload(req.body);
      }
      req.body = await normalizeHierarchyReferencePayload(tableName, req.body);
      validateTableSpecificPayload(tableName, req.body);
      const fields = Object.keys(req.body);
      const placeholders = fields.map(() => "?").join(", ");
      const values = Object.values(req.body);

      if (tableName === "users" && req.body.password) {
        const passIdx = fields.indexOf("password");
        values[passIdx] = bcrypt.hashSync(req.body.password, 10);
      }

      const duplicateError = await checkDuplicateRecord(tableName, req.body);
      if (duplicateError) {
        return res.status(400).json({ error: duplicateError });
      }

      if (tableName === "rooms") {
        const hierarchyError = await validateRoomHierarchy(req.body);
        if (hierarchyError) return res.status(400).json({ error: hierarchyError });
        const restroomValidationError = await getRestroomValidationError(req.body);
        if (restroomValidationError) return res.status(400).json({ error: restroomValidationError });
      }

      if (tableName === "department_allocations") {
        if (normalizeRoleLabel((req as any).user?.role) === "HOD") {
          const accessibleDepartmentIds = getAccessibleDepartmentIdSet((req as any).user);
          if (!req.body.department_id || !accessibleDepartmentIds.has(req.body.department_id.toString())) {
            return res.status(403).json({ error: "You can map rooms only for your assigned departments." });
          }
          const hodRoomAllocationError = await getHodRoomAllocationLinkError(req.body.room_id, (req as any).user?.id, req.body.semester, req.body.academic_calendar_id);
          if (hodRoomAllocationError) return res.status(400).json({ error: hodRoomAllocationError });
        }
        if (req.body.mapping_mode !== "Common School Resource") {
          const hodPoolError = await getSchoolHodRoomPoolError(req.body.room_id, req.body.school_id, req.body.semester);
          if (hodPoolError) return res.status(400).json({ error: hodPoolError });
        }
        const room = await db.prepare("SELECT room_number, capacity, room_type, is_bookable FROM rooms WHERE id = ?").get(req.body.room_id) as any;
        if (!room) return res.status(400).json({ error: "Please select a valid room." });
        const bookableError = await getBookableRoomError(req.body.room_id);
        if (bookableError) return res.status(400).json({ error: bookableError });
        if ((parseInt(req.body.capacity, 10) || 0) > room.capacity) {
          return res.status(400).json({ error: `Room ${room.room_number} capacity is ${room.capacity}, but required capacity is ${req.body.capacity}.` });
        }
        req.body.room_type = room.room_type;
        const roomTypeIndex = fields.indexOf("room_type");
        if (roomTypeIndex >= 0) values[roomTypeIndex] = req.body.room_type;
      }

      if (tableName === "hod_room_allocations") {
        const room = await db.prepare("SELECT room_number, capacity, room_type, is_bookable FROM rooms WHERE id = ?").get(req.body.room_id) as any;
        if (!room) return res.status(400).json({ error: "Please select a valid room." });
        const hodUser = await db.prepare("SELECT id, role FROM users WHERE id = ?").get(req.body.hod_user_id) as any;
        if (!hodUser || normalizeRoleLabel(hodUser.role) !== "HOD") {
          return res.status(400).json({ error: "Please select a valid HOD user." });
        }
        const bookableError = await getBookableRoomError(req.body.room_id);
        if (bookableError) return res.status(400).json({ error: bookableError });
        req.body.room_type = room.room_type;
        req.body.capacity = room.capacity;
      }

      if (tableName === "batch_room_allocations") {
        const bookableError = await getBookableRoomError(req.body.room_id);
        if (bookableError) return res.status(400).json({ error: bookableError });
        const departmentAllocationError = await getDepartmentAllocationLinkError(req.body.room_id, req.body.department_id, req.body.semester, undefined, req.body.academic_calendar_id);
        if (departmentAllocationError) return res.status(400).json({ error: departmentAllocationError });
        const overlapError = await getBatchAllocationOverlapError(req.body);
        if (overlapError) return res.status(400).json({ error: overlapError });
      }

      if (tableName === "schedules") {
        const bookableError = await getBookableRoomError(req.body.room_id);
        if (bookableError) return res.status(400).json({ error: bookableError });
        const temporaryAllocationConflict = await getTemporaryAllocationScheduleConflict(
          req.body.room_id,
          req.body.day_of_week,
          req.body.start_time,
          req.body.end_time,
        );
        if (temporaryAllocationConflict) return res.status(400).json({ error: "This room has an overlapping temporary allocation for one or more matching schedule slots." });
        req.body.schedule_code = await assignScheduleCode(req.body);
      }

      if (tableName === "bookings") {
        req.body.request_type = normalizeBookingRequestType(req.body.request_type);
        req.body.faculty_name = (req as any).user?.name?.toString().trim() || req.body.faculty_name?.toString().trim() || "Unknown";
        req.body.requester_user_id = (req as any).user?.id ?? null;
        const requiresAssignedRoom = !isAdditionalRoomBooking(req.body);
        if (!req.body.date || !req.body.start_time || !req.body.end_time) {
          return res.status(400).json({ error: "Date, start time, and end time are required." });
        }
        if (requiresAssignedRoom && !req.body.room_id) {
          return res.status(400).json({ error: "Please select a room for a department room booking." });
        }
        if (!requiresAssignedRoom) {
          req.body.room_id = null;
          if (hasInvalidOptionalCapacity(req.body.required_capacity) || hasInvalidOptionalCapacity(req.body.student_count)) {
            return res.status(400).json({ error: "Capacity must be a positive whole number when provided." });
          }
        }
        if (req.body.room_id) {
          const restrictionError = await getBuildingBookingRestriction(req.body.room_id, req.body.date);
          if (restrictionError) return res.status(400).json({ error: restrictionError });
          const bookableError = await getBookableRoomError(req.body.room_id);
          if (bookableError) return res.status(400).json({ error: bookableError });
        }
        if (!req.body.department_id) {
          return res.status(400).json({ error: "Department is required so the request can go to the respective HOD." });
        }
        const department = await db.prepare("SELECT name FROM departments WHERE id = ?").get(req.body.department_id) as any;
        if (!department) {
          return res.status(400).json({ error: "Please select a valid department." });
        }
        req.body.purpose_type = normalizeBookingPurposeType(req.body.purpose_type);
        if (!["Pending", "Approved"].includes(req.body.status || "Pending")) {
          req.body.status = "Pending";
          const statusIndex = fields.indexOf("status");
          if (statusIndex >= 0) values[statusIndex] = req.body.status;
        }
        if (req.body.status === "Approved" && !(isAdminRole((req as any).user.role) || ["Dean (P&M)"].includes((req as any).user.role))) {
          req.body.status = "Pending";
          const statusIndex = fields.indexOf("status");
          if (statusIndex >= 0) values[statusIndex] = req.body.status;
        }
        if (req.body.status === "Approved" && !req.body.room_id) {
          req.body.status = "Pending";
          const statusIndex = fields.indexOf("status");
          if (statusIndex >= 0) values[statusIndex] = req.body.status;
        }

        if (isPastDateTime(req.body.date, req.body.start_time)) {
          return res.status(400).json({ error: "Past booking times are not allowed." });
        }

        const duplicateOpenRequest = await getDuplicateOpenBookingRequest(req.body);
        if (duplicateOpenRequest) {
          return res.status(400).json({ error: "You already have an active request for this room and time slot." });
        }

        const conflictingBooking = await getApprovedBookingConflict(req.body);
        if (conflictingBooking) {
          return res.status(400).json({ error: "This room already has an approved booking for the selected time slot." });
        }
        const timetableConflict = await getTimetableBookingConflict(req.body);
        if (timetableConflict) {
          return res.status(400).json({ error: "This room has a timetable session during the selected time slot. Choose another vacant room or time." });
        }
        const temporaryConflict = await getTemporaryAllocationConflict(req.body.room_id, req.body.date, req.body.start_time, req.body.end_time);
        if (temporaryConflict) {
          return res.status(400).json({ error: "This room already has a temporary allocation for the selected time slot." });
        }

        const timingPolicy = await getBookingTimingPolicyDetails(req.body);
        req.body.timing_override = timingPolicy.timingOverride;
        if (timingPolicy.purposeType === "Academic Regular" && timingPolicy.slots.length > 0 && !timingPolicy.matchesWindow) {
          return res.status(400).json({ error: "Academic Regular bookings must match the active department timing-profile slot window exactly." });
        }
        if (!fields.includes("purpose_type")) {
          fields.push("purpose_type");
          values.push(req.body.purpose_type);
        } else {
          values[fields.indexOf("purpose_type")] = req.body.purpose_type;
        }
        if (!fields.includes("faculty_name")) {
          fields.push("faculty_name");
          values.push(req.body.faculty_name);
        } else {
          values[fields.indexOf("faculty_name")] = req.body.faculty_name;
        }
        if (!fields.includes("requester_user_id")) {
          fields.push("requester_user_id");
          values.push(req.body.requester_user_id);
        } else {
          values[fields.indexOf("requester_user_id")] = req.body.requester_user_id;
        }
        if (!fields.includes("timing_override")) {
          fields.push("timing_override");
          values.push(req.body.timing_override);
        } else {
          values[fields.indexOf("timing_override")] = req.body.timing_override;
        }
      }

      const insertPlaceholders = fields.map(() => "?").join(", ");
      const info = tableName === "users"
        ? await db.transaction(async (transactionDb) => {
            const createdUser = await transactionDb.prepare(`INSERT INTO ${tableName} (${fields.join(", ")}) VALUES (${insertPlaceholders})`).run(...values);
            await syncUserOfficialLink(transactionDb, createdUser.lastInsertRowid!, requestedOfficialId);
            return createdUser;
          })
        : await db.prepare(`INSERT INTO ${tableName} (${fields.join(", ")}) VALUES (${insertPlaceholders})`).run(...values);
      if (tableName === "users" && userAssignmentPayload) {
        await syncUserSchoolAssignments(info.lastInsertRowid, userAssignmentPayload);
        await syncUserDepartmentAssignments(info.lastInsertRowid, userAssignmentPayload);
      }
      if (tableName === "bookings") {
        const requestLabel = isAdditionalRoomBooking(req.body) ? "an additional room requirement" : (req.body.event_name || "a room");
        const message = `${req.body.faculty_name} requested ${requestLabel} on ${req.body.date} from ${req.body.start_time} to ${req.body.end_time}.`;
        await createBookingActivityLog(
          { id: info.lastInsertRowid, ...req.body },
          { name: (req as any).user?.name || req.body.faculty_name, role: (req as any).user?.role || "Requester" },
          {
            actionType: "created",
            title: "Request submitted",
            message,
            statusTo: req.body.status || "Pending",
            roomIdTo: req.body.room_id ?? null,
            noteText: req.body.notes || req.body.status_remark || null,
          }
        );
        if (req.body.status === "Pending") {
          await createRequesterNotification(req.body, "Room request submitted", `${req.body.event_name || "Your room request"} was submitted for approval.`);
          await notifyBookingAuthorities(req.body, "New room request", message);
          const competingRequests = await getCompetingOpenBookingRequests(req.body, info.lastInsertRowid);
          if (competingRequests.length > 0) {
            await notifyBookingAuthorities(
              req.body,
              "Competing room requests",
              `${req.body.event_name || "A room request"} overlaps with ${competingRequests.length} other active request(s) for the same room and time. Dean (P&M) can take the final decision.`
            );
          }
        } else {
          await createRequesterNotification(req.body, "Room booking approved", `${req.body.event_name || "Your room request"} is approved.`);
          await notifyBookingAuthorities(req.body, "Room booking approved", `${req.body.event_name || "A room request"} was approved directly.`);
        }
        await syncTemporaryRoomAllocationForBooking({ id: info.lastInsertRowid, ...req.body }, { name: (req as any).user?.name || null, role: (req as any).user?.role || null });
      }
      bustServerCache(tableName);
      res.json({ id: info.lastInsertRowid, ...req.body });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.put(`/api/${tableName}/:id`, authenticate, async (req, res) => {
    if (tableName === "users" && !getUserManagementPolicy((req as any).user)) {
      return res.status(403).json({ error: "You do not have permission to manage users." });
    }
    if (tableName === "hod_room_allocations" && !canManageHodRoomAllocations((req as any).user?.role)) {
      return res.status(403).json({ error: "You do not have permission to allocate rooms to HOD users." });
    }
    if (tableName === "space_assignments" && !canManageSpaceAssignments((req as any).user?.role)) {
      return res.status(403).json({ error: "You do not have permission to manage official or department space assignments." });
    }
    if (tableName === "custom_roles" && !canManageRoleCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage the role catalog." });
    }
    if (ROOM_CATALOG_TABLES.has(tableName) && !canManageRoomClassificationCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage the room classification catalog." });
    }
    if (DESIGNATION_CATALOG_TABLES.has(tableName) && !canManageDesignationCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage the designation catalog." });
    }
    if (OFFICIAL_RESPONSIBILITY_TABLES.has(tableName) && !canManageOfficialResponsibilities((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can manage official responsibilities." });
    }
    if (tableName === "official_responsibility_assignments") {
      try {
        req.body = await normalizeOfficialResponsibilityPayload(req.body);
        if (req.body.assignment_kind === "HOD") {
          await assertHodResponsibility(req.body);
        } else {
          await assertNotHodOfficialResponsibility(req.body);
        }
      } catch (error: any) {
        return res.status(400).json({ error: error.message });
      }
    }
    const requestedUserPassword = tableName === "users"
      ? req.body.password?.toString().trim() || ""
      : "";
    if (tableName === "users" && !requestedUserPassword) {
      delete req.body.password;
    }
    if (tableName === "users" && requestedUserPassword.length > 0 && requestedUserPassword.length < 8) {
      return res.status(400).json({ error: "Password / Admin Reset must contain at least 8 characters." });
    }
    if (tableName === "users" && requestedUserPassword && !['Administrator', 'Master Admin'].includes(normalizeRoleLabel((req as any).user?.role))) {
      return res.status(403).json({ error: "Only an Administrator or Master Admin can reset user passwords." });
    }
    if (tableName === "users" && requestedUserPassword) {
      req.body.password = requestedUserPassword;
      req.body.force_password_change = 1;
    }
    if (tableName === "bookings") {
      await ensureBookingColumnsReady();
    }
    const userAssignmentPayload = tableName === "users"
      ? {
          assigned_schools: req.body.assigned_schools,
          assigned_school_ids: req.body.assigned_school_ids,
          primary_school_id: req.body.primary_school_id,
          primary_school: req.body.primary_school,
          school: req.body.school,
          assigned_departments: req.body.assigned_departments,
          assigned_department_ids: req.body.assigned_department_ids,
          primary_department_id: req.body.primary_department_id,
          primary_department: req.body.primary_department,
          department: req.body.department,
        }
      : null;
    if (tableName === "rooms") {
      req.body = normalizeRoomPayload(req.body);
    }

    let requestedOfficialId: number | null = null;
    try {
      if (tableName === "users") {
        requestedOfficialId = normalizeRequestedOfficialId(req.body.official_id);
        delete req.body.official_id;
      }
      const existingItem = await db.prepare(`SELECT * FROM ${tableName} WHERE ${idField} = ?`).get(req.params.id) as any;
      if (!existingItem) {
        return res.status(404).json({ error: `${tableName} record not found.` });
      }
      if (tableName === "bookings") existingItem.date = assignmentCalendarDate(existingItem.date) || existingItem.date;
      if (tableName === "users") {
        if (!(await canActorManageExistingUser((req as any).user, existingItem))) {
          return res.status(403).json({ error: "You can manage only subordinate users allowed for your account." });
        }
        req.body = await normalizeUserPayload(req.body, existingItem);
        if (!requestedUserPassword) {
          delete req.body.password;
        }
        await assertActorCanManageUserPayload((req as any).user, req.body, existingItem);
        if (userAssignmentPayload) Object.assign(userAssignmentPayload, {
          assigned_schools: req.body.assigned_schools,
          assigned_school_ids: req.body.assigned_school_ids,
          primary_school_id: req.body.primary_school_id,
          primary_school: req.body.primary_school,
          school: req.body.school,
          assigned_departments: req.body.assigned_departments,
          assigned_department_ids: req.body.assigned_department_ids,
          primary_department_id: req.body.primary_department_id,
          primary_department: req.body.primary_department,
          department: req.body.department,
        });
        delete req.body.assigned_schools;
        delete req.body.assigned_school_ids;
        delete req.body.primary_school_id;
        delete req.body.primary_school;
        delete req.body.assigned_departments;
        delete req.body.assigned_department_ids;
        delete req.body.primary_department_id;
        delete req.body.primary_department;
      }
      if (tableName === "academic_calendars") {
        req.body = await normalizeAcademicCalendarPayload({ ...existingItem, ...req.body });
      }
      if (tableName === "department_allocations" || tableName === "hod_room_allocations") {
        req.body = await normalizeAcademicRoomAllocationPayload(tableName, { ...existingItem, ...req.body });
      }
      if (tableName === "timing_profiles") {
        req.body = await normalizeTimingProfilePayload({ ...existingItem, ...req.body });
      }
      if (tableName === "batch_room_allocations") {
        req.body = await normalizeBatchRoomAllocationPayload({ ...existingItem, ...req.body });
      }
      if (tableName === "schedules") {
        req.body = normalizeSchedulePayload({ ...existingItem, ...req.body });
      }
      if (tableName === "faculties") {
        req.body = normalizeFacultyPayload({ ...existingItem, ...req.body });
      }
      if (tableName === "cameras") {
        req.body = normalizeCameraPayload({ ...existingItem, ...req.body });
      }
      if (tableName === "space_assignments") {
        req.body = await normalizeSpaceAssignmentPayload({ ...existingItem, ...req.body });
      }
      req.body = await normalizeHierarchyReferencePayload(tableName, req.body);
      validateTableSpecificPayload(tableName, { ...existingItem, ...req.body });
      let fields = Object.keys(req.body);
      let setClause = fields.map(f => `${f} = ?`).join(", ");
      let values = [...Object.values(req.body), req.params.id];
      const duplicateError = await checkDuplicateRecord(tableName, { ...existingItem, ...req.body }, req.params.id);
      if (duplicateError) {
        return res.status(400).json({ error: duplicateError });
      }

      if (tableName === "rooms") {
        const hierarchyError = await validateRoomHierarchy({ ...existingItem, ...req.body }, req.params.id);
        if (hierarchyError) return res.status(400).json({ error: hierarchyError });
        const restroomValidationError = await getRestroomValidationError({ ...existingItem, ...req.body });
        if (restroomValidationError) return res.status(400).json({ error: restroomValidationError });
      }

      if (tableName === "department_allocations") {
        const nextAllocation = { ...existingItem, ...req.body };
        if (normalizeRoleLabel((req as any).user?.role) === "HOD") {
          const accessibleDepartmentIds = getAccessibleDepartmentIdSet((req as any).user);
          if (!nextAllocation.department_id || !accessibleDepartmentIds.has(nextAllocation.department_id.toString())) {
            return res.status(403).json({ error: "You can map rooms only for your assigned departments." });
          }
          const hodRoomAllocationError = await getHodRoomAllocationLinkError(nextAllocation.room_id, (req as any).user?.id, nextAllocation.semester, nextAllocation.academic_calendar_id);
          if (hodRoomAllocationError) return res.status(400).json({ error: hodRoomAllocationError });
        }
        if (nextAllocation.mapping_mode !== "Common School Resource") {
          const hodPoolError = await getSchoolHodRoomPoolError(nextAllocation.room_id, nextAllocation.school_id, nextAllocation.semester);
          if (hodPoolError) return res.status(400).json({ error: hodPoolError });
        }
        const room = await db.prepare("SELECT room_number, capacity, room_type, is_bookable FROM rooms WHERE id = ?").get(nextAllocation.room_id) as any;
        if (!room) return res.status(400).json({ error: "Please select a valid room." });
        const bookableError = await getBookableRoomError(nextAllocation.room_id);
        if (bookableError) return res.status(400).json({ error: bookableError });
        if ((parseInt(nextAllocation.capacity, 10) || 0) > room.capacity) {
          return res.status(400).json({ error: `Room ${room.room_number} capacity is ${room.capacity}, but required capacity is ${nextAllocation.capacity}.` });
        }
        req.body.room_type = room.room_type;
      }

      if (tableName === "hod_room_allocations") {
        const nextAllocation = { ...existingItem, ...req.body };
        const room = await db.prepare("SELECT room_number, capacity, room_type, is_bookable FROM rooms WHERE id = ?").get(nextAllocation.room_id) as any;
        if (!room) return res.status(400).json({ error: "Please select a valid room." });
        const hodUser = await db.prepare("SELECT id, role FROM users WHERE id = ?").get(nextAllocation.hod_user_id) as any;
        if (!hodUser || normalizeRoleLabel(hodUser.role) !== "HOD") {
          return res.status(400).json({ error: "Please select a valid HOD user." });
        }
        const bookableError = await getBookableRoomError(nextAllocation.room_id);
        if (bookableError) return res.status(400).json({ error: bookableError });
        const changedScope = !idsEqual(existingItem?.room_id, nextAllocation.room_id)
          || !idsEqual(existingItem?.hod_user_id, nextAllocation.hod_user_id)
          || normalizeSemesterKey(existingItem?.semester) !== normalizeSemesterKey(nextAllocation.semester);
        if (changedScope) {
          const dependentMappings = await countDependentDepartmentRoomMappingsForHodAllocation(
            existingItem?.room_id,
            existingItem?.hod_user_id,
            existingItem?.semester,
          );
          if (dependentMappings > 0) {
            return res.status(400).json({ error: "This HOD Room Allocation is already used by Department Room Mapping. Remove or reassign those department mappings first." });
          }
        }
        req.body.room_type = room.room_type;
        req.body.capacity = room.capacity;
      }

      if (tableName === "batch_room_allocations") {
        const nextAllocation = { ...existingItem, ...req.body };
        const bookableError = await getBookableRoomError(nextAllocation.room_id);
        if (bookableError) return res.status(400).json({ error: bookableError });
        const departmentAllocationError = await getDepartmentAllocationLinkError(nextAllocation.room_id, nextAllocation.department_id, nextAllocation.semester, undefined, nextAllocation.academic_calendar_id);
        if (departmentAllocationError) return res.status(400).json({ error: departmentAllocationError });
        const overlapError = await getBatchAllocationOverlapError(nextAllocation, req.params.id);
        if (overlapError) return res.status(400).json({ error: overlapError });
      }

      if (tableName === "schedules") {
        const nextSchedule = { ...existingItem, ...req.body };
        const bookableError = await getBookableRoomError(nextSchedule.room_id);
        if (bookableError) return res.status(400).json({ error: bookableError });
        const temporaryAllocationConflict = await getTemporaryAllocationScheduleConflict(
          nextSchedule.room_id,
          nextSchedule.day_of_week,
          nextSchedule.start_time,
          nextSchedule.end_time,
        );
        if (temporaryAllocationConflict) return res.status(400).json({ error: "This room has an overlapping temporary allocation for one or more matching schedule slots." });
        req.body.schedule_code = await assignScheduleCode(req.body, req.params.id, existingItem);
      }

      if (tableName === "bookings") {
        if (existingItem.multi_request_id) {
          if (req.body.multi_request_id !== undefined || req.body.request_group_id !== undefined || req.body.requester_user_id !== undefined) return res.status(400).json({ error: "The request reference and requester cannot be changed." });
          if (req.body.room_type != null && normalizeRoomTypeValue(req.body.room_type) !== normalizeRoomTypeValue(existingItem.room_type)) return res.status(400).json({ error: "The requested room type cannot be changed during allocation." });
        }
        const nextBooking = { ...existingItem, ...req.body };
        if (existingItem.multi_request_id && nextBooking.room_id && ((req.body.room_id != null && !idsEqual(existingItem.room_id, req.body.room_id)) || req.body.status === 'Approved')) {
          if (!isDecisionRole((req as any).user?.role)) return res.status(403).json({ error: "Only an authorised planner can assign a room." });
          const chosenRoom = await db.prepare("SELECT room_type, capacity FROM rooms WHERE id = ?").get(nextBooking.room_id) as any;
          if (!chosenRoom || normalizeRoomTypeValue(chosenRoom.room_type) !== normalizeRoomTypeValue(existingItem.room_type)) return res.status(400).json({ error: "The room must match the requested room type." });
          if (Number(existingItem.required_capacity || 0) > Number(chosenRoom.capacity || 0)) return res.status(400).json({ error: "The room does not meet the requested capacity." });
          const conflict = await getApprovedBookingConflict(nextBooking, req.params.id) || await getTimetableBookingConflict(nextBooking) || await getTemporaryAllocationConflict(nextBooking.room_id, nextBooking.date, nextBooking.start_time, nextBooking.end_time, req.params.id);
          if (conflict) return res.status(400).json({ error: "This room is no longer available for the requested time." });
        }
        nextBooking.request_type = normalizeBookingRequestType(nextBooking.request_type);
        req.body.request_type = nextBooking.request_type;
        const requiresAssignedRoom = !isAdditionalRoomBooking(nextBooking);
        if (requiresAssignedRoom && !nextBooking.room_id) {
          return res.status(400).json({ error: "Please select a room for a department room booking." });
        }
        if (!requiresAssignedRoom) {
          if (hasInvalidOptionalCapacity(nextBooking.required_capacity) || hasInvalidOptionalCapacity(nextBooking.student_count)) {
            return res.status(400).json({ error: "Capacity must be a positive whole number when provided." });
          }
        }
        if (nextBooking.room_id) {
          if (!["Rejected", "Postponed", "No Room Available", "Waitlisted", "Clarification Required"].includes(nextBooking.status)) {
            const restrictionError = await getBuildingBookingRestriction(nextBooking.room_id, nextBooking.date);
            if (restrictionError) return res.status(400).json({ error: restrictionError });
          }
          const bookableError = await getBookableRoomError(nextBooking.room_id);
          if (bookableError) return res.status(400).json({ error: bookableError });
        }
        nextBooking.purpose_type = normalizeBookingPurposeType(nextBooking.purpose_type);
        req.body.purpose_type = nextBooking.purpose_type;
        const requestedStatus = req.body.status;
        const role = (req as any).user.role;
        const isRequester = isBookingRequester(existingItem, (req as any).user);
        const accessibleDepartmentIds = getAccessibleDepartmentIdSet((req as any).user);
        const isDepartmentHod = role === "HOD"
          && nextBooking?.department_id != null
          && accessibleDepartmentIds.has(nextBooking.department_id.toString());

        if (requestedStatus === "HOD Recommended") {
          if (!isDepartmentHod) {
            return res.status(403).json({ error: "Only the respective department HOD can recommend this room request." });
          }
          if (isRequester) {
            return res.status(403).json({ error: "An HOD cannot recommend their own room request. It must be decided by the authorised higher approver." });
          }
          if (existingItem.status !== "Pending") {
            return res.status(400).json({ error: "Only pending requests can be recommended by HOD." });
          }
        }
        if (bookingDeanWorkflowStatuses.includes(requestedStatus)) {
          const deanCanDecide = isAdminRole(role) || ["Dean (P&M)"].includes(role);
          const deputyCanDecide = role === "Deputy Dean (P&M)" && ["Pending", "HOD Recommended"].includes(existingItem.status);
          const requesterCanCancel = requestedStatus === "Rejected" && isRequester;
          if (!deanCanDecide && !deputyCanDecide && !requesterCanCancel) {
            return res.status(403).json({ error: "Only an authorised planning officer or administrator can decide this request." });
          }
        }
        if (requestedStatus === "Pending" && !isRequester && !(isAdminRole(role) || ["Dean (P&M)"].includes(role))) {
          return res.status(403).json({ error: "Only the requester, Admin, Master Admin, or Dean (P&M) can reopen this request." });
        }
        if (requestedStatus === "Pending" && !["Rejected", "Postponed", "Clarification Required"].includes(existingItem.status)) {
          return res.status(400).json({ error: "Only rejected or postponed requests can be reopened." });
        }
        if (requestedStatus === "HOD Recommended") {
          req.body.recommended_by = (req as any).user.name;
        }
        if (bookingDeanWorkflowStatuses.includes(requestedStatus)) {
          req.body.decided_by = (req as any).user.name;
        }
        if (requestedStatus === "Approved" && !nextBooking.room_id) {
          return res.status(400).json({ error: "Assign a room before approving this booking request." });
        }
        if (nextBooking.room_id && nextBooking.date && nextBooking.start_time && nextBooking.end_time && isPastDateTime(nextBooking.date, nextBooking.start_time)) {
          return res.status(400).json({ error: "Past booking times are not allowed." });
        }

        if (openBookingStatuses.includes(nextBooking.status)) {
          const duplicateOpenRequest = await getDuplicateOpenBookingRequest(nextBooking, req.params.id);
          if (duplicateOpenRequest) {
            return res.status(400).json({ error: "This requester already has an active request for this room and time slot." });
          }
        }

        if (nextBooking.status === "Approved" && nextBooking.room_id && nextBooking.date && nextBooking.start_time && nextBooking.end_time) {
          const conflictingBooking = await getApprovedBookingConflict(nextBooking, req.params.id);
          if (conflictingBooking) {
            return res.status(400).json({ error: "This room already has an approved booking for the selected time slot." });
          }
          const timetableConflict = await getTimetableBookingConflict(nextBooking);
          if (timetableConflict) {
            return res.status(400).json({ error: "This room has a timetable session during the selected time slot. Choose another vacant room or time." });
          }
          const temporaryConflict = await getTemporaryAllocationConflict(nextBooking.room_id, nextBooking.date, nextBooking.start_time, nextBooking.end_time, req.params.id);
          if (temporaryConflict) {
            return res.status(400).json({ error: "This room already has a temporary allocation for the selected time slot." });
          }
        }

        const timingPolicy = await getBookingTimingPolicyDetails(nextBooking);
        req.body.timing_override = timingPolicy.timingOverride;
        if (timingPolicy.purposeType === "Academic Regular" && timingPolicy.slots.length > 0 && !timingPolicy.matchesWindow) {
          return res.status(400).json({ error: "Academic Regular bookings must match the active department timing-profile slot window exactly." });
        }
      }

      fields = Object.keys(req.body);
      setClause = fields.map(f => `${f} = ?`).join(", ");
      values = [...Object.values(req.body), req.params.id];
      if (tableName === "users" && req.body.password) {
        const passIdx = fields.indexOf("password");
        values[passIdx] = bcrypt.hashSync(req.body.password, 10);
      }
      if (tableName === "users") {
        await db.transaction(async (transactionDb) => {
          await transactionDb.prepare(`UPDATE ${tableName} SET ${setClause} WHERE ${idField} = ?`).run(...values);
          await syncUserOfficialLink(transactionDb, req.params.id, requestedOfficialId);
        });
      } else if (tableName === "bookings") {
        const updatedBooking = { ...existingItem, ...req.body, id: existingItem.id };
        const actor = { name: (req as any).user?.name || null, role: (req as any).user?.role || null };
        await db.transaction(async (transactionDb) => {
          if (updatedBooking.multi_request_id && updatedBooking.room_id && openBookingStatuses.includes(updatedBooking.status)) {
            if (transactionDb.dialect === 'postgres') await transactionDb.prepare('SELECT id FROM rooms WHERE id = ? FOR UPDATE').get(updatedBooking.room_id);
            const sibling = await transactionDb.prepare(`SELECT id FROM bookings WHERE multi_request_id = ? AND id != ? AND room_id = ? AND date = ? AND start_time < ? AND end_time > ? AND status IN (${openBookingStatuses.map(() => '?').join(', ')})`).get(updatedBooking.multi_request_id, updatedBooking.id, updatedBooking.room_id, updatedBooking.date, updatedBooking.end_time, updatedBooking.start_time, ...openBookingStatuses);
            if (sibling) throw new Error('This room is already assigned to another requirement in this request for an overlapping time.');
          }
          await transactionDb.prepare(`UPDATE ${tableName} SET ${setClause} WHERE ${idField} = ?`).run(...values);
          await syncTemporaryRoomAllocationForBooking(updatedBooking, actor, transactionDb);
        });
      } else {
        await db.prepare(`UPDATE ${tableName} SET ${setClause} WHERE ${idField} = ?`).run(...values);
      }
      if (tableName === "users" && userAssignmentPayload) {
        await syncUserSchoolAssignments(req.params.id, userAssignmentPayload);
        await syncUserDepartmentAssignments(req.params.id, userAssignmentPayload);
      }
      let bookingFollowupWarning = '';
      try {
      if (tableName === "bookings") {
        const updatedBooking = { ...existingItem, ...req.body, id: existingItem.id };
        const actor = { name: (req as any).user?.name || null, role: (req as any).user?.role || null };
        if (existingItem.room_id?.toString?.() !== updatedBooking.room_id?.toString?.()) {
          await createBookingActivityLog(updatedBooking, actor, {
            actionType: "room_assigned",
            title: updatedBooking.room_id ? "Room assigned" : "Room cleared",
            message: updatedBooking.room_id
              ? `${actor.name || "A user"} assigned a room to ${existingItem.event_name || "this request"}.`
              : `${actor.name || "A user"} cleared the assigned room from ${existingItem.event_name || "this request"}.`,
            roomIdFrom: existingItem.room_id ?? null,
            roomIdTo: updatedBooking.room_id ?? null,
            noteText: req.body.allocation_note || null,
          });
          if (updatedBooking.room_id) {
            const title = "Room assigned";
            const message = `${actor.name || "A planner"} assigned a room to ${updatedBooking.event_name || "your request"}.`;
            await createRequesterNotification(updatedBooking, title, message);
            await notifyBookingAuthorities(updatedBooking, title, message);
          }
        }
        if (existingItem.status !== updatedBooking.status) {
          await createBookingActivityLog(updatedBooking, actor, {
            actionType: "status_changed",
            title: `Status changed to ${updatedBooking.status}`,
            message: `${actor.name || "A user"} changed the status from ${existingItem.status || "Pending"} to ${updatedBooking.status || "Pending"}.`,
            statusFrom: existingItem.status ?? null,
            statusTo: updatedBooking.status ?? null,
            roomIdTo: updatedBooking.room_id ?? null,
            noteText: req.body.status_remark || null,
          });
        } else if (req.body.status_remark && req.body.status_remark !== existingItem.status_remark) {
          await createBookingActivityLog(updatedBooking, actor, {
            actionType: "status_note_updated",
            title: "Decision remark updated",
            message: `${actor.name || "A user"} updated the decision remark.`,
            statusTo: updatedBooking.status ?? null,
            noteText: req.body.status_remark,
          });
        } else if (req.body.allocation_note && req.body.allocation_note !== existingItem.allocation_note) {
          await createBookingActivityLog(updatedBooking, actor, {
            actionType: "allocation_note_updated",
            title: "Allocation note updated",
            message: `${actor.name || "A user"} updated the allocation note.`,
            roomIdTo: updatedBooking.room_id ?? null,
            noteText: req.body.allocation_note,
          });
        }
        if (
          existingItem.status === "Approved"
          && ["Rejected", "Postponed"].includes(updatedBooking.status)
        ) {
          await alertWaitlistedBookingsForFreedSlot(existingItem);
        }
      }
      if (tableName === "bookings" && req.body.status) {
        const title = req.body.status === "HOD Recommended" ? "Request recommended" : `Request ${req.body.status}`;
        const actor = (req as any).user.name;
        const message = `${actor} updated ${existingItem.event_name || "a room request"} to ${req.body.status}.`;
        await createRequesterNotification({ ...existingItem, ...req.body, id: existingItem.id }, title, message);
        if (req.body.status === "HOD Recommended") {
          await createRoleNotifications([{ role: 'Dean (P&M)' }, { role: 'Deputy Dean (P&M)' }], title, message);
        }
        if (bookingDeanWorkflowStatuses.includes(req.body.status)) {
          const departmentName = await getBookingDepartmentName(existingItem);
          await createRoleNotifications([{ role: 'Dean (P&M)' }, { role: 'Deputy Dean (P&M)' }, ...(departmentName ? [{ role: 'HOD', department: departmentName }] : [])], title, message);
        }
      }
      } catch (error: any) {
        if (tableName !== 'bookings') throw error;
        console.error('Booking update committed but activity or notification follow-up failed:', error);
        bookingFollowupWarning = 'The booking was saved, but an activity or notification update failed. Check the booking and notify the requester if needed.';
      }
      bustServerCache(tableName);
      res.json({ success: true, ...(bookingFollowupWarning ? { warning: bookingFollowupWarning } : {}) });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete(`/api/${tableName}/reset`, authenticate, async (req, res) => {
    if (tableName === "users" && !isAdminRole((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can reset all users." });
    }
    if (tableName === "hod_room_allocations" && !canManageHodRoomAllocations((req as any).user?.role)) {
      return res.status(403).json({ error: "You do not have permission to reset HOD room allocations." });
    }
    if (tableName === "space_assignments" && !canManageSpaceAssignments((req as any).user?.role)) {
      return res.status(403).json({ error: "You do not have permission to reset official or department space assignments." });
    }
    if (tableName === "custom_roles" && !canManageRoleCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can reset the role catalog." });
    }
    if (ROOM_CATALOG_TABLES.has(tableName) && !canManageRoomClassificationCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can reset the room classification catalog." });
    }
    if (DESIGNATION_CATALOG_TABLES.has(tableName) && !canManageDesignationCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can reset the designation catalog." });
    }
    if (OFFICIAL_RESPONSIBILITY_TABLES.has(tableName) && !canManageOfficialResponsibilities((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can reset official responsibilities." });
    }
    try {
      if (tableName === "department_allocations") {
        const dependentCount = await db.prepare("SELECT COUNT(*) as total FROM batch_room_allocations").get() as any;
        if ((Number(dependentCount?.total) || 0) > 0) {
          return res.status(400).json({ error: "Batch Room Allocations still depend on Department Allocations. Remove batch allocations first." });
        }
      }
      if (tableName === "hod_room_allocations") {
        const dependentCount = await db.prepare("SELECT COUNT(*) as total FROM department_allocations").get() as any;
        if ((Number(dependentCount?.total) || 0) > 0) {
          return res.status(400).json({ error: "Department Room Mappings still depend on HOD Room Allocations. Remove department mappings first." });
        }
      }
      if (tableName === "users") {
        await db.prepare(`DELETE FROM user_school_assignments`).run();
        await db.prepare(`DELETE FROM user_department_assignments`).run();
      }
      if (tableName === "custom_roles") {
        const assignedRoles = await db.prepare(`
          SELECT cr.role_name, COUNT(u.id) AS user_count
          FROM custom_roles cr
          JOIN users u ON LOWER(TRIM(u.role)) = LOWER(TRIM(cr.role_name))
          GROUP BY cr.id, cr.role_name
          HAVING COUNT(u.id) > 0
          ORDER BY cr.role_name
          LIMIT 5
        `).all() as any[];
        if (assignedRoles.length > 0) {
          const names = assignedRoles.map((role: any) => `${role.role_name} (${role.user_count})`).join(', ');
          return res.status(400).json({ error: `Cannot reset the Application Role Catalog because these roles are assigned to users: ${names}. Reassign those users or mark the roles Inactive instead.` });
        }
      }
      await db.prepare(`DELETE FROM ${tableName}`).run();
      bustServerCache(tableName);
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete(`/api/${tableName}/:id`, authenticate, async (req, res) => {
    if (tableName === "users" && !getUserManagementPolicy((req as any).user)) {
      return res.status(403).json({ error: "You do not have permission to remove users." });
    }
    if (tableName === "hod_room_allocations" && !canManageHodRoomAllocations((req as any).user?.role)) {
      return res.status(403).json({ error: "You do not have permission to remove HOD room allocations." });
    }
    if (tableName === "space_assignments" && !canManageSpaceAssignments((req as any).user?.role)) {
      return res.status(403).json({ error: "You do not have permission to remove official or department space assignments." });
    }
    if (tableName === "custom_roles" && !canManageRoleCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can remove custom roles." });
    }
    if (ROOM_CATALOG_TABLES.has(tableName) && !canManageRoomClassificationCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can remove room classification catalog records." });
    }
    if (DESIGNATION_CATALOG_TABLES.has(tableName) && !canManageDesignationCatalog((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can remove designation catalog records." });
    }
    if (OFFICIAL_RESPONSIBILITY_TABLES.has(tableName) && !canManageOfficialResponsibilities((req as any).user?.role)) {
      return res.status(403).json({ error: "Only Admin or Master Admin can remove official responsibilities." });
    }
    try {
      const existingItem = await db.prepare(`SELECT * FROM ${tableName} WHERE ${idField} = ?`).get(req.params.id) as any;
      if (tableName === "users" && !(await canActorManageExistingUser((req as any).user, existingItem))) {
        return res.status(403).json({ error: "You can remove only subordinate users allowed for your account." });
      }
      if (tableName === "users") {
        await db.prepare(`DELETE FROM user_school_assignments WHERE user_id = ?`).run(req.params.id);
        await db.prepare(`DELETE FROM user_department_assignments WHERE user_id = ?`).run(req.params.id);
      }
      if (tableName === "custom_roles" && existingItem?.role_name) {
        const assignedCount = await db.prepare(`
          SELECT COUNT(*) AS total
          FROM users
          WHERE LOWER(TRIM(role)) = LOWER(TRIM(?))
        `).get(existingItem.role_name) as any;
        if ((Number(assignedCount?.total) || 0) > 0) {
          return res.status(400).json({ error: `This application role is assigned to ${assignedCount.total} user(s). Reassign those users or set the role to Inactive instead.` });
        }
      }
      if (tableName === "department_allocations" && existingItem) {
        const dependentBatchAllocations = await countDependentBatchRoomAllocations(
          existingItem.room_id,
          existingItem.department_id,
          existingItem.semester,
        );
        if (dependentBatchAllocations > 0) {
          return res.status(400).json({ error: "This Department Allocation is still used by Batch Room Allocations. Remove or reassign those batch allocations first." });
        }
      }
      if (tableName === "hod_room_allocations" && existingItem) {
        const dependentMappings = await countDependentDepartmentRoomMappingsForHodAllocation(
          existingItem.room_id,
          existingItem.hod_user_id,
          existingItem.semester,
        );
        if (dependentMappings > 0) {
          return res.status(400).json({ error: "This HOD Room Allocation is still used by Department Room Mapping. Remove or reassign those department mappings first." });
        }
      }
      await db.prepare(`DELETE FROM ${tableName} WHERE ${idField} = ?`).run(req.params.id);
      if (tableName === "bookings" && existingItem) {
        await syncTemporaryRoomAllocationForBooking({ ...existingItem, status: "Revoked", room_id: null }, { name: (req as any).user?.name || null, role: (req as any).user?.role || null });
        const actor = (req as any).user.name;
        const title = "Room request deleted";
        const message = `${actor} deleted ${existingItem.event_name || "a room request"} for ${existingItem.date || "the selected date"}.`;
        await createBookingActivityLog(existingItem, { name: actor, role: (req as any).user?.role || null }, {
          actionType: "deleted",
          title,
          message,
          statusFrom: existingItem.status ?? null,
          roomIdFrom: existingItem.room_id ?? null,
          noteText: existingItem.status_remark || existingItem.allocation_note || null,
        });
        await createRequesterNotification(existingItem, title, message);
        await notifyBookingAuthorities(existingItem, title, message);
        if (existingItem.status === "Approved") {
          await alertWaitlistedBookingsForFreedSlot(existingItem);
        }
      }
      bustServerCache(tableName);
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });
};

app.delete("/api/department_allocations/cleanup/odd", authenticate, async (_req, res) => {
  try {
    const allocations = await db.prepare(`
      SELECT id, room_id, department_id, semester
      FROM department_allocations
      ORDER BY id ASC
    `).all() as any[];

    const oddAllocations = allocations.filter(allocation => normalizeSemesterKey(allocation?.semester) === "odd");

    if (oddAllocations.length === 0) {
      return res.json({ success: true, deletedCount: 0, skippedCount: 0, skipped: [] });
    }

    const skipped: Array<{ id: any; reason: string }> = [];
    let deletedCount = 0;

    for (const allocation of oddAllocations) {
      const dependentBatchAllocations = await countDependentBatchRoomAllocations(
        allocation.room_id,
        allocation.department_id,
        allocation.semester,
      );

      if (dependentBatchAllocations > 0) {
        skipped.push({
          id: allocation.id,
          reason: "Batch Room Allocations still depend on this Odd semester mapping.",
        });
        continue;
      }

      await db.prepare("DELETE FROM department_allocations WHERE id = ?").run(allocation.id);
      deletedCount += 1;
    }

    res.json({
      success: true,
      deletedCount,
      skippedCount: skipped.length,
      skipped,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/faculties/:facultyCode/profile", authenticate, async (req, res) => {
  try {
    const facultyCode = req.params.facultyCode?.toString().trim() || "";
    if (!facultyCode) {
      return res.status(400).json({ error: "Faculty Code is required." });
    }

    const faculty = await db.prepare(`
      SELECT *
      FROM faculties
      WHERE LOWER(TRIM(faculty_code)) = LOWER(TRIM(?))
    `).get(facultyCode) as any;
    if (!faculty) {
      return res.status(404).json({ error: "Faculty profile not found." });
    }
    for (const field of ["cv_file_name", "cv_upload_date", "cv_file_size"]) {
      faculty[field] = normalizeOptionalProfileFileField(faculty[field]);
    }
    for (const field of ["cv_file_url_path", "faculty_photo_url_path"]) {
      faculty[field] = normalizeProfileFileUrlPath(faculty[field]);
      if (faculty[field] && !(await localUploadPathExists(faculty[field]))) {
        faculty[field] = "";
      }
    }

    const [allFaculties, scheduleRows] = await Promise.all([
      db.prepare("SELECT faculty_code, display_name, full_name, school, department FROM faculties").all() as Promise<any[]>,
      db.prepare(`
        SELECT
          schedules.*,
          rooms.room_number,
          departments.name AS department_name,
          schools.name AS school_name
        FROM schedules
        LEFT JOIN rooms ON rooms.id = schedules.room_id
        LEFT JOIN departments ON departments.id = schedules.department_id
        LEFT JOIN schools ON schools.id = departments.school_id
        ORDER BY day_of_week ASC, start_time ASC, course_name ASC, course_code ASC, schedules.id ASC
      `).all() as Promise<any[]>,
    ]);

    const matchedScheduleRows = scheduleRows.filter((schedule) => {
      const matchedFaculty = resolveFacultyProfileFromSchedule(schedule, allFaculties);
      return normalizeImportMatchValue(matchedFaculty?.faculty_code) === normalizeImportMatchValue(faculty.faculty_code);
    });
    const teachingAssignments = Array.from(new Map(matchedScheduleRows.map((schedule) => [
      [
        schedule.program,
        schedule.course_name,
        schedule.course_code,
        schedule.semester,
        schedule.section,
        schedule.day_of_week,
        schedule.start_time,
        schedule.end_time,
        schedule.room_id || schedule.room_label || schedule.room_number,
      ].map(value => normalizeImportMatchValue(value)).join("|"),
      schedule,
    ] as const)).values());

    const profileFields = [
      "full_name",
      "display_name",
      "employee_id",
      "designation",
      "joining_designation",
      "employment_type",
      "faculty_status",
      "school",
      "department",
      "official_email",
      "phone_number",
      "office_room_cabin",
      "date_of_joining",
      "teaching_experience_years",
      "research_experience_years",
      "industry_experience_years",
      "total_experience_years",
      "experience_display",
      "highest_qualification",
      "qualification_institution",
      "year_of_qualification",
      "specialization",
      "subjects_expertise",
      "research_interests",
      "profile_summary",
      "orcid_id",
      "orcid_url",
      "scopus_author_id",
      "scopus_url",
      "web_of_science_researcherid",
      "web_of_science_url",
      "publications_count_snapshot",
      "citations_count_snapshot",
      "h_index_snapshot",
      "projects_count_snapshot",
      "patents_count_snapshot",
      "phd_guided_count_snapshot",
      "metrics_last_updated_on",
      "cv_file_name",
      "cv_file_url_path",
      "cv_upload_date",
      "cv_file_size",
      "faculty_photo_url_path",
    ];
    const completedFieldCount = profileFields.filter(field => {
      const value = faculty?.[field];
      return value !== undefined && value !== null && value !== "";
    }).length;
    const profileCompletion = profileFields.length > 0
      ? Math.round((completedFieldCount / profileFields.length) * 100)
      : 0;

    res.json({
      faculty,
      teachingAssignments,
      profileCompletion,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/faculties/:facultyCode/cv", authenticate, async (req, res) => {
  try {
    const facultyCode = req.params.facultyCode?.toString().trim() || "";
    if (!facultyCode) {
      return res.status(400).json({ error: "Faculty Code is required." });
    }

    const faculty = await db.prepare(`
      SELECT id, faculty_code
      FROM faculties
      WHERE LOWER(TRIM(faculty_code)) = LOWER(TRIM(?))
    `).get(facultyCode) as any;
    if (!faculty) {
      return res.status(404).json({ error: "Faculty profile not found." });
    }

    const { fileName, mimeType, data } = req.body || {};
    const allowedMimeTypes = new Set([
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ]);
    const originalFileName = fileName?.toString?.().trim?.() || "";
    const extension = path.extname(originalFileName).toLowerCase();
    const allowedExtensions = new Set([".pdf", ".doc", ".docx"]);
    if (!originalFileName || !data || !allowedMimeTypes.has(mimeType) || !allowedExtensions.has(extension)) {
      return res.status(400).json({ error: "Please upload a PDF, DOC, or DOCX CV file." });
    }

    const base64Data = data.toString().includes(",")
      ? data.toString().split(",").pop()
      : data.toString();
    const buffer = Buffer.from(base64Data || "", "base64");
    if (!buffer.length) {
      return res.status(400).json({ error: "Uploaded CV file is empty." });
    }
    if (buffer.length > 20 * 1024 * 1024) {
      return res.status(400).json({ error: "CV file size must be 20 MB or smaller." });
    }

    await fs.promises.mkdir(facultyCvUploadDir, { recursive: true });
    const safeFileName = sanitizeUploadFileName(originalFileName, "cv");
    const storedFileName = `${sanitizeUploadFileName(faculty.faculty_code, "faculty").replace(/\.[^.]+$/, "")}_${Date.now()}_${safeFileName}`;
    const storedPath = path.join(facultyCvUploadDir, storedFileName);
    await fs.promises.writeFile(storedPath, buffer);

    const cvFileUrlPath = `/uploads/faculty-cv/${storedFileName}`;
    const cvUploadDate = new Intl.DateTimeFormat("en-IN", {
      timeZone: APP_TIME_ZONE,
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date());
    const cvFileSize = formatFileSize(buffer.length);

    await db.prepare(`
      UPDATE faculties
      SET cv_file_name = ?,
          cv_file_url_path = ?,
          cv_upload_date = ?,
          cv_file_size = ?
      WHERE id = ?
    `).run(originalFileName, cvFileUrlPath, cvUploadDate, cvFileSize, faculty.id);

    res.json({
      success: true,
      cv_file_name: originalFileName,
      cv_file_url_path: cvFileUrlPath,
      cv_upload_date: cvUploadDate,
      cv_file_size: cvFileSize,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/faculties/:facultyCode/photo", authenticate, async (req, res) => {
  try {
    const facultyCode = req.params.facultyCode?.toString().trim() || "";
    if (!facultyCode) {
      return res.status(400).json({ error: "Faculty Code is required." });
    }

    const faculty = await db.prepare(`
      SELECT id, faculty_code
      FROM faculties
      WHERE LOWER(TRIM(faculty_code)) = LOWER(TRIM(?))
    `).get(facultyCode) as any;
    if (!faculty) {
      return res.status(404).json({ error: "Faculty profile not found." });
    }

    const { fileName, mimeType, data } = req.body || {};
    const allowedMimeTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
    ]);
    const originalFileName = fileName?.toString?.().trim?.() || "";
    const extension = path.extname(originalFileName).toLowerCase();
    const allowedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
    if (!originalFileName || !data || !allowedMimeTypes.has(mimeType) || !allowedExtensions.has(extension)) {
      return res.status(400).json({ error: "Please upload a JPG, PNG, or WebP faculty photo." });
    }

    const base64Data = data.toString().includes(",")
      ? data.toString().split(",").pop()
      : data.toString();
    const buffer = Buffer.from(base64Data || "", "base64");
    if (!buffer.length) {
      return res.status(400).json({ error: "Uploaded faculty photo is empty." });
    }
    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: "Faculty photo size must be 5 MB or smaller." });
    }

    await fs.promises.mkdir(facultyPhotoUploadDir, { recursive: true });
    const safeFileName = sanitizeUploadFileName(originalFileName, "photo");
    const storedFileName = `${sanitizeUploadFileName(faculty.faculty_code, "faculty").replace(/\.[^.]+$/, "")}_${Date.now()}_${safeFileName}`;
    const storedPath = path.join(facultyPhotoUploadDir, storedFileName);
    await fs.promises.writeFile(storedPath, buffer);

    const facultyPhotoUrlPath = `/uploads/faculty-photos/${storedFileName}`;

    await db.prepare(`
      UPDATE faculties
      SET faculty_photo_url_path = ?
      WHERE id = ?
    `).run(facultyPhotoUrlPath, faculty.id);

    res.json({
      success: true,
      faculty_photo_url_path: facultyPhotoUrlPath,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/cameras/:id/hls/start", authenticate, async (req, res) => {
  try {
    const camera = await db.prepare("SELECT * FROM cameras WHERE id = ?").get(req.params.id) as any;
    if (!camera) {
      return res.status(404).json({ error: "Camera not found." });
    }

    const streamType = camera.stream_type?.toString().trim().toLowerCase() || "";
    if (streamType !== "rtsp") {
      return res.status(400).json({ error: "Only RTSP cameras need backend HLS conversion." });
    }

    const streamUrl = normalizeHikvisionRtspChannelPath(camera.stream_url, camera.channel_number, camera.stream_number);
    if (!streamUrl) {
      return res.status(400).json({ error: "RTSP Stream URL is required before live preview can start. Add the exact VLC-tested RTSP URL in Stream URL." });
    }

    if (isVercelRuntime) {
      return res.status(503).json({
        error: "Live RTSP preview cannot run on Vercel/serverless hosting because FFmpeg must keep running and HLS files must stay on the same server between preview requests. Deploy this backend on a persistent server on the campus/VPN network, then start live preview again.",
      });
    }

    const rtspEndpoint = parseRtspEndpoint(streamUrl);
    if (!rtspEndpoint) {
      return res.status(400).json({ error: "Stream URL is not a valid RTSP URL. Use a URL like rtsp://user:password@nvr-host:554/Streaming/Channels/202." });
    }

    const reachability = await waitForTcpConnection(rtspEndpoint.host, rtspEndpoint.port, 5000);
    if (!reachability.reachable) {
      const privateNetworkHint = isPrivateIpv4Address(rtspEndpoint.host)
        ? ` ${rtspEndpoint.host} is a private campus/LAN address, so the Smart Campus server must run on the same network/VPN, or the Stream URL must use a reachable public NVR address and forwarded RTSP port.`
        : "";
      return res.status(502).json({
        error: `RTSP endpoint ${rtspEndpoint.host}:${rtspEndpoint.port} is not reachable from this server. ${reachability.error}${privateNetworkHint}`,
      });
    }

    const ffmpegReady = await checkFfmpegAvailable();
    if (!ffmpegReady) {
      return res.status(503).json({ error: `FFmpeg is not installed or not available at "${getFfmpegPath()}". Install FFmpeg on the server, set FFMPEG_PATH, or keep the bundled tools/ffmpeg/bin/ffmpeg.exe file, then restart the server and start live preview again.` });
    }

    const key = sanitizeCameraStreamSessionKey(camera.id);
    const streamDirectory = path.resolve(cameraStreamRoot, key);
    const streamRootResolved = path.resolve(cameraStreamRoot);
    if (!streamDirectory.startsWith(streamRootResolved)) {
      return res.status(400).json({ error: "Invalid camera stream directory." });
    }

    stopCameraStreamProcess(camera.id);
    recentCameraStreamErrors.delete(key);
    await fs.promises.rm(streamDirectory, { recursive: true, force: true });
    await fs.promises.mkdir(streamDirectory, { recursive: true });

    const playlistPath = path.join(streamDirectory, "index.m3u8");
    const transport = (req.body?.transport || camera.stream_transport || "TCP").toString().trim().toLowerCase() === "udp" ? "udp" : "tcp";
    const ffmpegArgs = [
      "-hide_banner",
      "-loglevel",
      "warning",
      "-rtsp_transport",
      transport,
      "-i",
      streamUrl,
      "-an",
      "-c:v",
      "copy",
      "-f",
      "hls",
      "-hls_time",
      "2",
      "-hls_list_size",
      "5",
      "-hls_flags",
      "delete_segments+append_list+omit_endlist",
      playlistPath,
    ];
    const processHandle = spawn(getFfmpegPath(), ffmpegArgs, { windowsHide: true });
    const streamState: CameraStreamState = {
      process: processHandle,
      directory: streamDirectory,
      playlistPath,
      startedAt: Date.now(),
      exitedAt: null,
      exitCode: null,
      exitSignal: null,
      lastError: "",
    };
    activeCameraStreams.set(key, streamState);

    processHandle.stderr.on("data", (chunk) => {
      streamState.lastError = maskSensitiveStreamUrl(chunk.toString()).slice(-1200);
      rememberCameraStreamError(key, streamState.lastError);
    });
    processHandle.once("exit", (code, signal) => {
      streamState.exitedAt = Date.now();
      streamState.exitCode = code;
      streamState.exitSignal = signal;
      if (streamState.lastError) {
        rememberCameraStreamError(key, streamState.lastError);
      } else if (code !== 0) {
        rememberCameraStreamError(key, `FFmpeg exited before creating a playable stream. Exit code: ${code ?? "-"}, signal: ${signal ?? "-"}.`);
      }
      const active = activeCameraStreams.get(key);
      if (active?.process === processHandle) activeCameraStreams.delete(key);
    });
    processHandle.once("error", (err) => {
      streamState.lastError = err.message;
      rememberCameraStreamError(key, err.message);
      const active = activeCameraStreams.get(key);
      if (active?.process === processHandle) activeCameraStreams.delete(key);
    });

    res.json({
      success: true,
      playlistUrl: `/api/camera-streams/${key}/index.m3u8`,
      transport,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Unable to start camera live preview." });
  }
});

app.post("/api/cameras/:id/hls/stop", authenticate, async (req, res) => {
  const stopped = stopCameraStreamProcess(req.params.id);
  res.json({ success: true, stopped });
});

app.get("/api/cameras/:id/hls/status", authenticate, async (req, res) => {
  const key = sanitizeCameraStreamSessionKey(req.params.id);
  const active = activeCameraStreams.get(key);
  res.json(await getCameraStreamHealth(key, active));
});

createCrudRoutes("faculties");
createCrudRoutes("users");
createCrudRoutes("custom_roles");
createCrudRoutes("room_usage_categories");
createCrudRoutes("room_type_catalog");
createCrudRoutes("room_type_usage_mappings");
createCrudRoutes("functional_categories");
createCrudRoutes("personnel_designations");
createCrudRoutes("designation_category_mappings");
createCrudRoutes("officials");
createCrudRoutes("official_responsibility_assignments");
createCrudRoutes("campuses");
createCrudRoutes("buildings");
createCrudRoutes("blocks");
createCrudRoutes("floors");
createCrudRoutes("cameras");

app.get("/api/bookings/:id/activity", authenticate, async (req, res) => {
  try {
    await ensureBookingActivityTable();
    const booking = await db.prepare("SELECT * FROM bookings WHERE id = ?").get(req.params.id) as any;
    if (!booking) {
      return res.status(404).json({ error: "Booking not found." });
    }
    const items = booking.request_group_id
      ? await db.prepare(`
          SELECT * FROM booking_activity
          WHERE request_group_id = ?
          ORDER BY created_at DESC, id DESC
        `).all(booking.request_group_id) as any[]
      : await db.prepare(`
          SELECT * FROM booking_activity
          WHERE booking_id = ?
          ORDER BY created_at DESC, id DESC
        `).all(req.params.id) as any[];
    res.json(items);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/bookings/:id/alternatives", authenticate, async (req, res) => {
  try {
    await ensureBookingAlternativesTable();
    const booking = await db.prepare("SELECT * FROM bookings WHERE id = ?").get(req.params.id) as any;
    if (!booking) {
      return res.status(404).json({ error: "Booking not found." });
    }
    const canAccess = await canAccessBookingWorkflow(booking, (req as any).user);
    if (!canAccess) {
      return res.status(403).json({ error: "You do not have access to these alternatives." });
    }
    const items = booking.request_group_id
      ? await db.prepare(`
          SELECT * FROM booking_alternatives
          WHERE request_group_id = ?
          ORDER BY created_at DESC, id DESC
        `).all(booking.request_group_id) as any[]
      : await db.prepare(`
          SELECT * FROM booking_alternatives
          WHERE booking_id = ?
          ORDER BY created_at DESC, id DESC
        `).all(booking.id) as any[];
    const canViewInternalDetails = isDecisionRole((req as any).user?.role || "");
    res.json(items.map(item => sanitizeBookingAlternative(item, canViewInternalDetails)));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/bookings/:id/alternatives", authenticate, async (req, res) => {
  try {
    await ensureBookingAlternativesTable();
    const actor = (req as any).user;
    if (!["Administrator", "Dean (P&M)", "Deputy Dean (P&M)"].includes(actor?.role)) {
      return res.status(403).json({ error: "Only Planning and Monitoring decision roles can suggest alternatives." });
    }
    const booking = await db.prepare("SELECT * FROM bookings WHERE id = ?").get(req.params.id) as any;
    if (!booking) {
      return res.status(404).json({ error: "Booking not found." });
    }
    if (!isAdditionalRoomBooking(booking)) {
      return res.status(400).json({ error: "Alternatives are currently supported for additional-room requests only." });
    }
    const suggestionPayload = {
      suggestedDate: req.body.suggested_date?.toString().trim() || "",
      suggestedStartTime: req.body.suggested_start_time?.toString().trim() || "",
      suggestedEndTime: req.body.suggested_end_time?.toString().trim() || "",
      suggestedCapacity: parseInt(req.body.suggested_capacity, 10) || null,
      suggestedRoomType: req.body.suggested_room_type?.toString().trim() || "",
      suggestedBuilding: req.body.suggested_building?.toString().trim() || "",
      suggestedRoomCount: parseInt(req.body.suggested_room_count, 10) || null,
      suggestionNote: req.body.suggestion_note?.toString().trim() || "",
      internalCandidateRoomIds: Array.isArray(req.body.internal_candidate_room_ids)
        ? req.body.internal_candidate_room_ids.map((item: any) => item?.toString?.()).filter(Boolean)
        : [],
    };
    const hasSuggestionContent = suggestionPayload.suggestedDate
      || suggestionPayload.suggestedStartTime
      || suggestionPayload.suggestedEndTime
      || suggestionPayload.suggestedCapacity
      || suggestionPayload.suggestedRoomType
      || suggestionPayload.suggestedBuilding
      || suggestionPayload.suggestedRoomCount
      || suggestionPayload.suggestionNote;
    if (!hasSuggestionContent) {
      return res.status(400).json({ error: "Add at least one alternative detail before sending it to the requester." });
    }

    const workflowItems = await getBookingWorkflowItems(booking);
    const alternativeBookingId = workflowItems[0]?.id || booking.id;
    const alternativeInfo = await db.prepare(`
      INSERT INTO booking_alternatives (
        booking_id,
        request_group_id,
        status,
        suggested_date,
        suggested_start_time,
        suggested_end_time,
        suggested_capacity,
        suggested_room_type,
        suggested_building,
        suggested_room_count,
        suggestion_note,
        internal_candidate_room_ids,
        created_by,
        created_role
      ) VALUES (?, ?, 'Pending Response', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      alternativeBookingId,
      booking.request_group_id ?? null,
      suggestionPayload.suggestedDate || null,
      suggestionPayload.suggestedStartTime || null,
      suggestionPayload.suggestedEndTime || null,
      suggestionPayload.suggestedCapacity,
      suggestionPayload.suggestedRoomType || null,
      suggestionPayload.suggestedBuilding || null,
      suggestionPayload.suggestedRoomCount,
      suggestionPayload.suggestionNote || null,
      suggestionPayload.internalCandidateRoomIds.length > 0 ? JSON.stringify(suggestionPayload.internalCandidateRoomIds) : null,
      actor.name || null,
      actor.role || null,
    );

    for (const item of workflowItems) {
      await db.prepare(`
        UPDATE bookings
        SET status = ?, status_remark = ?, decided_by = ?
        WHERE id = ?
      `).run("Awaiting Alternative Response", suggestionPayload.suggestionNote || "Alternative shared for requester review.", actor.name || null, item.id);
    }

    await createBookingActivityLog(booking, { name: actor.name || null, role: actor.role || null }, {
      actionType: "alternative_suggested",
      title: "Alternative shared",
      message: `${actor.name || "A planner"} shared an alternative arrangement with the requester.`,
      statusFrom: booking.status ?? null,
      statusTo: "Awaiting Alternative Response",
      noteText: suggestionPayload.suggestionNote || null,
    });
    await createRequesterNotification(booking, "Alternative proposal shared", `${booking.event_name || "Your request"} has an alternative arrangement for your response.`);
    await notifyBookingAuthorities(booking, "Alternative proposal shared", `${actor.name || "A planner"} shared an alternative arrangement for ${booking.event_name || "this request"}.`);

    const createdAlternative = await db.prepare("SELECT * FROM booking_alternatives WHERE id = ?").get(alternativeInfo.lastInsertRowid) as any;
    res.json(sanitizeBookingAlternative(createdAlternative, true));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/bookings/:id/alternatives/:alternativeId/respond", authenticate, async (req, res) => {
  try {
    await ensureBookingAlternativesTable();
    const actor = (req as any).user;
    const booking = await db.prepare("SELECT * FROM bookings WHERE id = ?").get(req.params.id) as any;
    if (!booking) {
      return res.status(404).json({ error: "Booking not found." });
    }
    if (!isBookingRequester(booking, actor)) {
      return res.status(403).json({ error: "Only the requester can respond to this alternative." });
    }
    const alternative = await db.prepare("SELECT * FROM booking_alternatives WHERE id = ?").get(req.params.alternativeId) as any;
    if (!alternative) {
      return res.status(404).json({ error: "Alternative not found." });
    }
    const workflowItems = await getBookingWorkflowItems(booking);
    const belongsToWorkflow = booking.request_group_id
      ? alternative.request_group_id === booking.request_group_id
      : Number(alternative.booking_id) === Number(booking.id);
    if (!belongsToWorkflow) {
      return res.status(400).json({ error: "This alternative does not belong to the selected request." });
    }
    if (alternative.status !== "Pending Response") {
      return res.status(400).json({ error: "This alternative already has a final response." });
    }
    const response = req.body.response?.toString().trim().toLowerCase();
    if (!["accept", "decline"].includes(response)) {
      return res.status(400).json({ error: "Response must be either accept or decline." });
    }
    const responseNote = req.body.response_note?.toString().trim() || "";
    const alternativeStatus = response === "accept" ? "Accepted" : "Declined";

    await db.prepare(`
      UPDATE booking_alternatives
      SET status = ?, response_note = ?, responded_by = ?, responded_role = ?, responded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(alternativeStatus, responseNote || null, actor.name || null, actor.role || null, alternative.id);

    if (response === "accept") {
      for (const item of workflowItems) {
        const nextDate = alternative.suggested_date || item.date;
        const nextStartTime = alternative.suggested_start_time || item.start_time;
        if (nextDate && nextStartTime && isPastDateTime(nextDate, nextStartTime)) {
          return res.status(400).json({ error: "The accepted alternative is already in the past. Ask Planning and Monitoring to send a fresh option." });
        }
      }
      for (const item of workflowItems) {
        await db.prepare(`
          UPDATE bookings
          SET
            date = ?,
            start_time = ?,
            end_time = ?,
            required_capacity = ?,
            room_type = ?,
            preferred_building = ?,
            status = ?,
            status_remark = ?,
            decided_by = NULL
          WHERE id = ?
        `).run(
          alternative.suggested_date || item.date,
          alternative.suggested_start_time || item.start_time,
          alternative.suggested_end_time || item.end_time,
          alternative.suggested_capacity || item.required_capacity || item.student_count || null,
          alternative.suggested_room_type || item.room_type || null,
          alternative.suggested_building || item.preferred_building || null,
          "Pending",
          responseNote || "Requester accepted the suggested alternative.",
          item.id,
        );
      }
      await createBookingActivityLog(booking, { name: actor.name || null, role: actor.role || null }, {
        actionType: "alternative_accepted",
        title: "Alternative accepted",
        message: `${actor.name || "The requester"} accepted the suggested alternative.`,
        statusFrom: booking.status ?? null,
        statusTo: "Pending",
        noteText: responseNote || null,
      });
      await notifyBookingAuthorities(booking, "Alternative accepted", `${actor.name || "The requester"} accepted an alternative for ${booking.event_name || "this request"}.`);
      await createRequesterNotification(booking, "Alternative accepted", `${booking.event_name || "Your request"} was updated with the accepted alternative and is back under review.`);
    } else {
      for (const item of workflowItems) {
        await db.prepare(`
          UPDATE bookings
          SET status = ?, status_remark = ?, decided_by = NULL
          WHERE id = ?
        `).run("No Room Available", responseNote || "Requester declined the suggested alternative.", item.id);
      }
      await createBookingActivityLog(booking, { name: actor.name || null, role: actor.role || null }, {
        actionType: "alternative_declined",
        title: "Alternative declined",
        message: `${actor.name || "The requester"} declined the suggested alternative.`,
        statusFrom: booking.status ?? null,
        statusTo: "No Room Available",
        noteText: responseNote || null,
      });
      await notifyBookingAuthorities(booking, "Alternative declined", `${actor.name || "The requester"} declined an alternative for ${booking.event_name || "this request"}.`);
      await createRequesterNotification(booking, "Alternative declined", `${booking.event_name || "Your request"} remains without a suitable room after declining the suggested option.`);
    }

    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/api/bookings/:id/revise", authenticate, async (req, res) => {
  try {
    const actor = (req as any).user;
    const booking = await db.prepare("SELECT * FROM bookings WHERE id = ?").get(req.params.id) as any;
    if (!booking) {
      return res.status(404).json({ error: "Booking not found." });
    }
    if (!isBookingRequester(booking, actor)) {
      return res.status(403).json({ error: "Only the requester can revise this request." });
    }
    if (!bookingRequesterRevisionStatuses.includes(booking.status)) {
      return res.status(400).json({ error: "This request is not currently open for requester revision." });
    }
    const workflowItems = await getBookingWorkflowItems(booking);
    const revisedDate = req.body.date?.toString().trim() || "";
    const revisedStartTime = req.body.start_time?.toString().trim() || "";
    const revisedEndTime = req.body.end_time?.toString().trim() || "";
    if ((revisedDate || revisedStartTime) && !(revisedDate && revisedStartTime && revisedEndTime)) {
      return res.status(400).json({ error: "Date, start time, and end time must be revised together." });
    }
    if (revisedDate && revisedStartTime && isPastDateTime(revisedDate, revisedStartTime)) {
      return res.status(400).json({ error: "Revised request timings cannot be in the past." });
    }
    const revisedCapacity = req.body.required_capacity != null && req.body.required_capacity !== ""
      ? (parseInt(req.body.required_capacity, 10) || 0)
      : null;
    if (revisedCapacity !== null && revisedCapacity <= 0) {
      return res.status(400).json({ error: "Required capacity must be greater than zero." });
    }
    const revisedNote = req.body.revision_note?.toString().trim() || req.body.notes?.toString().trim() || "";

    for (const item of workflowItems) {
      if (isAdditionalRoomBooking(item)) continue;
      const restrictionError = await getBuildingBookingRestriction(item.room_id, revisedDate || item.date);
      if (restrictionError) return res.status(400).json({ error: restrictionError });
    }

    for (const item of workflowItems) {
      await db.prepare(`
        UPDATE bookings
        SET
          date = ?,
          start_time = ?,
          end_time = ?,
          required_capacity = ?,
          room_type = ?,
          preferred_building = ?,
          notes = ?,
          status = ?,
          status_remark = ?,
          decided_by = NULL,
          room_id = CASE WHEN request_type = 'Additional Room' THEN NULL ELSE room_id END
        WHERE id = ?
      `).run(
        revisedDate || item.date,
        revisedStartTime || item.start_time,
        revisedEndTime || item.end_time,
        revisedCapacity || item.required_capacity || item.student_count || null,
        req.body.room_type?.toString().trim() || item.room_type || null,
        req.body.preferred_building?.toString().trim() || item.preferred_building || null,
        req.body.notes?.toString().trim() || item.notes || null,
        "Pending",
        revisedNote || "Requester revised the requirements.",
        item.id,
      );
    }

    await createBookingActivityLog(booking, { name: actor.name || null, role: actor.role || null }, {
      actionType: "request_revised",
      title: "Requirements revised",
      message: `${actor.name || "The requester"} revised the room requirements.`,
      statusFrom: booking.status ?? null,
      statusTo: "Pending",
      noteText: revisedNote || null,
    });
    await notifyBookingAuthorities(booking, "Request revised", `${actor.name || "The requester"} revised ${booking.event_name || "this request"} and sent it back for review.`);
    await createRequesterNotification(booking, "Request revised", `${booking.event_name || "Your request"} was updated and returned for review.`);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/temporary-room-allocations", authenticate, async (req, res) => {
  try {
    await ensureTemporaryRoomAllocationsTable();
    await refreshTemporaryRoomAllocationStatuses();
    const actor = (req as any).user;
    const requestedDepartmentId = req.query.departmentId?.toString() || req.query.department_id?.toString() || "";
    const requestedBookingId = req.query.bookingId?.toString() || req.query.booking_id?.toString() || "";
    let items = await db.prepare(`
      SELECT *
      FROM temporary_room_allocations
      ORDER BY approved_date DESC, start_time DESC, id DESC
    `).all() as any[];

    if (actor?.role === "HOD") {
      const accessibleDepartmentIds = getAccessibleDepartmentIdSet(actor);
      items = items.filter((item: any) => item?.temporary_department_id != null && accessibleDepartmentIds.has(item.temporary_department_id.toString()));
    }
    if (requestedDepartmentId) {
      items = items.filter((item: any) => idsEqual(item?.temporary_department_id, requestedDepartmentId) || idsEqual(item?.original_department_id, requestedDepartmentId));
    }
    if (requestedBookingId) {
      items = items.filter((item: any) => idsEqual(item?.booking_id, requestedBookingId));
    }
    res.json(items);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get(`/api/rooms`, authenticate, async (req, res) => {
  try {
    await ensureTemporaryRoomAllocationsTable();
    await refreshTemporaryRoomAllocationStatuses();
    const scopedRoomIds = await getScopedMappedRoomIdsForUser((req as any).user);
    const { date: currentDate, time: currentTime } = getCampusDateTimeParts();

    // Batch pre-fetch #1: scheduled room IDs (single query via academic calendar logic)
    const activeSchedules = await getEffectiveSchedulesForDate(currentDate, schedule =>
      schedule.start_time <= currentTime && schedule.end_time > currentTime
    );
    const scheduledRoomIds = new Set(
      (activeSchedules as any[]).map(s => s.room_id?.toString()).filter(Boolean)
    );

    // Batch pre-fetch #2: booked room IDs (single query — replaces N per-room queries)
    const bookedRoomIds = new Set(
      (await db.prepare(`
        SELECT DISTINCT room_id FROM bookings
        WHERE date = ? AND status = 'Approved' AND start_time <= ? AND end_time > ?
      `).all(currentDate, currentTime, currentTime) as any[])
        .map((b: any) => b.room_id?.toString()).filter(Boolean)
    );
    const activeTemporaryAllocations = await db.prepare(`
      SELECT room_id
      FROM temporary_room_allocations
      WHERE approved_date = ? AND status IN ('Upcoming', 'Active') AND start_time <= ? AND end_time > ?
    `).all(currentDate, currentTime, currentTime) as any[];
    const temporaryAllocatedRoomIds = new Set(activeTemporaryAllocations.map((item: any) => item.room_id?.toString()).filter(Boolean));

    // Push location filtering to SQL with JOINs — eliminates 3 extra lookup queries
    const floorId = req.query.floor_id?.toString() || "";
    const blockId = req.query.block_id?.toString() || "";
    const buildingId = req.query.building_id?.toString() || "";
    const campusId = req.query.campus_id?.toString() || "";

    let roomItems: any[];
    if (floorId || blockId || buildingId || campusId) {
      const whereParts: string[] = [];
      const whereValues: any[] = [];
      if (floorId) { whereParts.push("r.floor_id = ?"); whereValues.push(floorId); }
      if (blockId) { whereParts.push("bl.id = ?"); whereValues.push(blockId); }
      if (buildingId) { whereParts.push("b.id = ?"); whereValues.push(buildingId); }
      if (campusId) { whereParts.push("b.campus_id = ?"); whereValues.push(campusId); }
      roomItems = await db.prepare(`
        SELECT r.* FROM rooms r
        LEFT JOIN floors f ON r.floor_id = f.id
        LEFT JOIN blocks bl ON f.block_id = bl.id
        LEFT JOIN buildings b ON bl.building_id = b.id
        WHERE ${whereParts.join(" AND ")}
      `).all(...whereValues) as any[];
    } else {
      roomItems = await db.prepare(`SELECT * FROM rooms`).all() as any[];
    }

    // Apply scope filter
    if (scopedRoomIds) {
      roomItems = roomItems.filter((room: any) => scopedRoomIds.has(room?.id?.toString?.() || ""));
    }

    // Enrich occupancy using pre-built Sets — O(1) per room, zero DB queries in loop
    const enrichedItems = roomItems.map((room: any) => {
      if (room.status !== 'Available') return room;
      if (scheduledRoomIds.has(room.id?.toString())) return { ...room, status: 'Occupied (Scheduled)' };
      if (bookedRoomIds.has(room.id?.toString())) return { ...room, status: 'Occupied (Booked)' };
      if (temporaryAllocatedRoomIds.has(room.id?.toString())) return { ...room, status: 'Occupied (Temporary Allocation)' };
      return room;
    });

    const requestedSearch = req.query.q?.toString().trim().toLowerCase() || "";
    const requestedSortKey = req.query.sortKey?.toString().trim() || "room_number";
    const requestedSortDir = normalizeImportMatchValue(req.query.sortDir) === "desc" ? "desc" : "asc";
    const requestedPage = Math.max(parseInt(req.query.page?.toString() || "1", 10) || 1, 1);
    const requestedPageSize = Math.min(Math.max(parseInt(req.query.pageSize?.toString() || "50", 10) || 50, 1), 200);
    const wantsPagination = req.query.paginate?.toString() === "1";
    const wantsServerQuery = wantsPagination || !!requestedSearch || !!req.query.sortKey?.toString().trim();
    const searchFields = (req.query.searchFields?.toString() || "")
      .split(",")
      .map(field => field.trim())
      .filter(Boolean);

    let filteredItems = enrichedItems;

    if (requestedSearch) {
      const allowedSearchFields = searchFields.length > 0
        ? searchFields
        : ["room_id", "room_number", "room_name", "room_type", "status", "usage_category", "lab_name", "room_aliases"];
      filteredItems = filteredItems.filter((room: any) =>
        allowedSearchFields.some((field) =>
          room?.[field] != null && room[field].toString().toLowerCase().includes(requestedSearch)
        )
      );
    }

    filteredItems.sort((left: any, right: any) => {
      const leftValue = left?.[requestedSortKey];
      const rightValue = right?.[requestedSortKey];
      const result = (leftValue ?? "").toString().localeCompare((rightValue ?? "").toString(), undefined, {
        numeric: true,
        sensitivity: "base",
      });
      return requestedSortDir === "desc" ? -result : result;
    });

    if (wantsServerQuery) {
      const total = filteredItems.length;
      const offset = (requestedPage - 1) * requestedPageSize;
      return res.json({
        items: filteredItems.slice(offset, offset + requestedPageSize),
        total,
        page: requestedPage,
        pageSize: requestedPageSize,
      });
    }

    res.json(filteredItems);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get(`/api/rooms/:roomId/schedule`, authenticate, async (req, res) => {
  try {
    await ensureTemporaryRoomAllocationsTable();
    await refreshTemporaryRoomAllocationStatuses();
    const { roomId } = req.params;
    const scopedRoomIds = await getScopedMappedRoomIdsForUser((req as any).user);
    if (scopedRoomIds && !scopedRoomIds.has(roomId?.toString?.() || "")) {
      return res.status(404).json({ error: "Room not found in your mapped scope." });
    }
      const { date } = req.query;
      const schedules = await getEffectiveSchedulesForDate(date as string, schedule => idsEqual(schedule.room_id, roomId));
      const bookings = await db.prepare(`SELECT * FROM bookings WHERE room_id = ? AND date = ? AND status = 'Approved'`).all(roomId, date);
      const temporaryAllocations = await db.prepare(`
        SELECT *
        FROM temporary_room_allocations
        WHERE room_id = ? AND approved_date = ?
        ORDER BY start_time ASC, id ASC
      `).all(roomId, date) as any[];

      res.json({ schedules, bookings, temporaryAllocations });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

createCrudRoutes("rooms");
createCrudRoutes("schools");
createCrudRoutes("departments");
createCrudRoutes("department_allocations");
createCrudRoutes("hod_room_allocations");
createCrudRoutes("space_assignments");
createCrudRoutes("academic_calendars");
createCrudRoutes("timing_profiles");
createCrudRoutes("batch_room_allocations");
createCrudRoutes("equipment");
createCrudRoutes("schedules");
createCrudRoutes("bookings");
createCrudRoutes("maintenance");

// --- TIMETABLE BUNDLE ---
// Returns all 8 data sets needed by TimetableBuilder in a single request,
// running all queries in parallel and leveraging the server-side cache.
app.get("/api/timetable-bundle", authenticate, async (req, res) => {
  try {
    await maybeSyncBatchAllocationStatuses();
    await ensureTemporaryRoomAllocationsTable();
    await refreshTemporaryRoomAllocationStatuses();

    const getCached = async (name: string): Promise<any[]> => {
      const hit = getFromServerCache(name);
      if (hit) return hit;
      const rows = await db.prepare(`SELECT * FROM ${name}`).all() as any[];
      setInServerCache(name, rows);
      return rows;
    };

    const getSchedules = async (): Promise<any[]> => {
      const hit = getFromServerCache("schedules");
      if (hit) return hit;
      const rows = await db.prepare("SELECT * FROM schedules").all() as any[];
      const hydrated = await backfillMissingScheduleCodes(rows);
      const deduped = deduplicateSchedules(hydrated).kept;
      setInServerCache("schedules", deduped);
      return deduped;
    };

    const [schedules, rooms, schools, departments, academic_calendars, timing_profiles, batch_room_allocations, department_allocations, hod_room_allocations, temporary_room_allocations] = await Promise.all([
      getSchedules(),
      getCached("rooms"),
      getCached("schools"),
      getCached("departments"),
      getCached("academic_calendars"),
      getCached("timing_profiles"),
      getCached("batch_room_allocations"),
      getCached("department_allocations"),
      getCached("hod_room_allocations"),
      db.prepare("SELECT * FROM temporary_room_allocations ORDER BY approved_date DESC, start_time DESC, id DESC").all(),
    ]);

    res.json({ schedules, rooms, schools, departments, academic_calendars, timing_profiles, batch_room_allocations, department_allocations, hod_room_allocations, temporary_room_allocations });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- DASHBOARD STATS ---

app.get("/api/dashboard/stats", authenticate, async (req, res) => {
  try {
    const totalBuildings = await db.prepare("SELECT COUNT(*) as count FROM buildings").get() as any;
    const totalRooms = await db.prepare("SELECT COUNT(*) as count FROM rooms").get() as any;
    const maintenanceRooms = await db.prepare("SELECT COUNT(*) as count FROM rooms WHERE status = 'Maintenance'").get() as any;
    const equipmentIssues = await db.prepare("SELECT COUNT(*) as count FROM maintenance WHERE status = 'Pending'").get() as any;
    const pendingBookings = await db.prepare("SELECT COUNT(*) as count FROM bookings WHERE status = 'Pending'").get() as any;
    
    // Calculate currently scheduled rooms
    const { date: currentDate, time: currentTime } = getCampusDateTimeParts();
    const daySchedules = await getEffectiveSchedulesForDate(currentDate);
    const activeSchedules = daySchedules.filter(schedule =>
      schedule.start_time <= currentTime && schedule.end_time > currentTime
    );
    const activeBookings = await db.prepare(`
      SELECT room_id FROM bookings 
      WHERE date = ? AND status = 'Approved' AND start_time <= ? AND end_time > ?
    `).all(currentDate, currentTime, currentTime) as any[];
    const activeScheduleRoomIds = new Set(
      activeSchedules.map(item => item.room_id).filter(Boolean)
    );
    const dayScheduleRoomIds = new Set(
      daySchedules.map(item => item.room_id).filter(Boolean)
    );
    const activeBookingRoomIds = new Set(
      activeBookings.map(item => item.room_id).filter(Boolean)
    );
    const occupiedRoomIds = new Set([
      ...activeScheduleRoomIds,
      ...activeBookingRoomIds,
    ]);

    const availableNow = Math.max(0, totalRooms.count - maintenanceRooms.count - occupiedRoomIds.size);

    const recentAlerts = await db.prepare(`
      SELECT m.*, r.room_number, bld.name as building_name
      FROM maintenance m
      JOIN rooms r ON m.room_id = r.id
      LEFT JOIN floors f ON r.floor_id = f.id
      LEFT JOIN blocks b ON f.block_id = b.id
      LEFT JOIN buildings bld ON b.building_id = bld.id
      ORDER BY m.reported_date DESC
      LIMIT 5
    `).all();

    res.json({
      totalBuildings: totalBuildings.count,
      availableNow: availableNow,
      equipmentIssues: equipmentIssues.count,
      pendingBookings: pendingBookings.count,
      // Scheduled rooms for the current day (stable metric), plus live-now subset.
      scheduledRooms: dayScheduleRoomIds.size,
      activeScheduledRooms: activeScheduleRoomIds.size,
      bookedRooms: activeBookingRoomIds.size,
      occupiedRooms: occupiedRoomIds.size,
      recentAlerts
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/dashboard/overview", authenticate, async (_req, res) => {
  try {
    const totalBuildings = await db.prepare("SELECT COUNT(*) as count FROM buildings").get() as any;
    const totalRooms = await db.prepare("SELECT COUNT(*) as count FROM rooms").get() as any;
    const maintenanceRooms = await db.prepare("SELECT COUNT(*) as count FROM rooms WHERE status = 'Maintenance'").get() as any;
    const equipmentIssues = await db.prepare("SELECT COUNT(*) as count FROM maintenance WHERE status = 'Pending'").get() as any;
    const pendingBookings = await db.prepare("SELECT COUNT(*) as count FROM bookings WHERE status = 'Pending'").get() as any;

    const { date: currentDate, time: currentTime } = getCampusDateTimeParts();
    const daySchedules = await getEffectiveSchedulesForDate(currentDate);
    const activeSchedules = daySchedules.filter((schedule: any) =>
      schedule.start_time <= currentTime && schedule.end_time > currentTime
    );
    const activeBookings = await db.prepare(`
      SELECT room_id, event_name, purpose, faculty_name, start_time, end_time FROM bookings
      WHERE date = ? AND status = 'Approved' AND start_time <= ? AND end_time > ?
    `).all(currentDate, currentTime, currentTime) as any[];
    const activeScheduleRoomIds = new Set(activeSchedules.map((item: any) => item.room_id).filter(Boolean));
    const dayScheduleRoomIds = new Set(daySchedules.map((item: any) => item.room_id).filter(Boolean));
    const activeBookingRoomIds = new Set(activeBookings.map((item: any) => item.room_id).filter(Boolean));
    const occupiedRoomIds = new Set([...activeScheduleRoomIds, ...activeBookingRoomIds]);
    const availableNow = Math.max(0, totalRooms.count - maintenanceRooms.count - occupiedRoomIds.size);

    const recentAlerts = await db.prepare(`
      SELECT m.*, r.room_number, bld.name as building_name
      FROM maintenance m
      JOIN rooms r ON m.room_id = r.id
      LEFT JOIN floors f ON r.floor_id = f.id
      LEFT JOIN blocks b ON f.block_id = b.id
      LEFT JOIN buildings bld ON b.building_id = bld.id
      ORDER BY m.reported_date DESC
      LIMIT 5
    `).all() as any[];

    const rooms = await db.prepare(`
      SELECT r.id, r.room_number, r.room_type, r.parent_room_id, r.room_layout, r.room_name, r.usage_category, r.is_bookable,
             r.lab_name, r.restroom_type, r.capacity, r.status, f.id as floor_id, f.floor_number,
             bld.id as building_id, bld.name as building_name, b.id as block_id, b.name as block_name
      FROM rooms r
      LEFT JOIN floors f ON r.floor_id = f.id
      LEFT JOIN blocks b ON f.block_id = b.id
      LEFT JOIN buildings bld ON b.building_id = bld.id
    `).all() as any[];
    const schedules = await db.prepare("SELECT room_id, department_id, year_of_study, semester, section, start_time, end_time FROM schedules").all() as any[];
    const approvedBookings = await db.prepare("SELECT room_id, date, start_time, end_time FROM bookings WHERE status = 'Approved'").all() as any[];
    const allBookings = await db.prepare("SELECT room_id, status, date FROM bookings").all() as any[];
    const maintenance = await db.prepare("SELECT room_id, status FROM maintenance").all() as any[];
    const departments = await db.prepare("SELECT id, name, school_id FROM departments").all() as any[];
    const schools = await db.prepare("SELECT id, name FROM schools").all() as any[];
    const allocations = await db.prepare(`
      SELECT room_id, department_id, school_id, id
      FROM department_allocations
      ORDER BY id DESC
    `).all() as any[];

    const latestAllocationByRoom = new Map<string, any>();
    allocations.forEach((allocation: any) => {
      const roomKey = allocation.room_id?.toString();
      if (roomKey && !latestAllocationByRoom.has(roomKey)) {
        latestAllocationByRoom.set(roomKey, allocation);
      }
    });

    const calculateHours = (start: string, end: string) => {
      if (!start || !end) return 0;
      const [h1, m1] = start.split(":").map(Number);
      const [h2, m2] = end.split(":").map(Number);
      return (h2 + m2 / 60) - (h1 + m1 / 60);
    };

    const baseReports = rooms.map((room: any) => {
      const roomSchedules = schedules.filter((schedule: any) => idsEqual(schedule.room_id, room.id));
      const roomApprovedBookings = approvedBookings.filter((booking: any) => idsEqual(booking.room_id, room.id));
      const roomAllBookings = allBookings.filter((booking: any) => idsEqual(booking.room_id, room.id));
      const allocation = latestAllocationByRoom.get(room.id?.toString());
      const inferredDepartmentCounts = new Map<number, number>();
      [...roomSchedules, ...roomAllBookings].forEach((entry: any) => {
        if (!entry.department_id) return;
        inferredDepartmentCounts.set(entry.department_id, (inferredDepartmentCounts.get(entry.department_id) || 0) + 1);
      });
      const inferredDepartmentId = Array.from(inferredDepartmentCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
      const resolvedDepartmentId = allocation?.department_id || inferredDepartmentId || null;
      const department = departments.find((dept: any) => dept.id === resolvedDepartmentId);
      const school = schools.find((item: any) => item.id === (allocation?.school_id || department?.school_id || null));
      const maintenanceIssues = maintenance.filter((item: any) => idsEqual(item.room_id, room.id) && item.status !== "Completed").length;
      const scheduledHours = roomSchedules.reduce((acc: number, schedule: any) => acc + calculateHours(schedule.start_time, schedule.end_time), 0);
      const bookedHours = roomApprovedBookings.reduce((acc: number, booking: any) => acc + calculateHours(booking.start_time, booking.end_time), 0);
      const utilization = ((scheduledHours + bookedHours) / 72) * 100;
      const yearTags = Array.from(new Set(roomSchedules
        .map((schedule: any) => {
          const normalizedYear = normalizeYearOfStudyKey(schedule?.year_of_study);
          if (normalizedYear) return normalizedYear;
          const semesterNumber = parseSemesterNumber(schedule?.semester);
          return semesterNumber ? Math.ceil(semesterNumber / 2).toString() : "";
        })
        .filter(Boolean)));
      const semesterTags = Array.from(new Set(roomSchedules
        .map((schedule: any) => normalizeSemesterKey(schedule?.semester))
        .filter(Boolean)))
        .map((tag: string) => tag === "odd" ? "Odd" : tag === "even" ? "Even" : tag);
      const sectionTags = Array.from(new Set(roomSchedules
        .map((schedule: any) => schedule?.section?.toString().trim())
        .filter(Boolean)));

      return {
        room_id: room.id,
        room_number: room.room_number,
        building: room.building_name,
        block: room.block_name,
        department: department?.name || "Unmapped",
        school: school?.name || "Unmapped",
        room_type: room.room_type,
        status: room.status,
        utilization: Math.min(100, Math.round(utilization)),
        maintenanceIssues,
        bookingStatuses: Array.from(new Set(roomAllBookings.map((booking: any) => booking.status).filter(Boolean))),
        bookingDates: roomAllBookings.map((booking: any) => booking.date).filter(Boolean),
        approvedBookingDates: roomApprovedBookings.map((booking: any) => booking.date).filter(Boolean),
        yearTags,
        semesterTags,
        sectionTags,
      };
    });

    const classifyRoomMix = (roomTypeValue: any) => {
      const roomType = normalizeRoomTypeValue(roomTypeValue);
      if ([
        "Classroom",
        "Smart Classroom",
        "Lecture Hall",
        "Tutorial Room",
        "Multipurpose Classroom",
        "Multipurpose Lecture Hall",
      ].includes(roomType)) return "classroom";
      if ([
        "Lab",
        "Computer Lab",
        "Research Lab",
        "Language Lab",
        "Workshop",
        "Studio",
        "Classroom Lab",
        "Multipurpose Lab",
      ].includes(roomType)) return "lab";
      return "";
    };

    const roomMix = baseReports.reduce((acc: { classrooms: number; labs: number }, room: any) => {
      const bucket = classifyRoomMix(room.room_type);
      if (bucket === "classroom") acc.classrooms += 1;
      if (bucket === "lab") acc.labs += 1;
      return acc;
    }, { classrooms: 0, labs: 0 });

    const schoolReports = Array.from(new Set(baseReports.map((report: any) => report.school).filter((s: any) => s && s !== "Unmapped"))).map((schoolName: string) => {
      const schoolRooms = baseReports.filter((report: any) => report.school === schoolName);
      const deptCount = new Set(
        schoolRooms
          .map((report: any) => report.department)
          .filter((departmentName: string) => departmentName && departmentName !== "Unmapped")
      ).size;
      const avgUtilization = schoolRooms.reduce((acc: number, report: any) => acc + report.utilization, 0) / (schoolRooms.length || 1);
      const roomTypeAverage = (allowedTypes: string[]) => {
        const matchingRooms = schoolRooms.filter((report: any) => allowedTypes.includes(normalizeRoomTypeValue(report.room_type)));
        if (!matchingRooms.length) return 0;
        return Math.round(matchingRooms.reduce((sum: number, report: any) => sum + report.utilization, 0) / matchingRooms.length);
      };

      return {
        name: schoolName,
        avgUtilization: Math.round(avgUtilization),
        deptCount,
        roomCount: schoolRooms.length,
        classroomUtilization: roomTypeAverage(["Classroom", "Seminar Hall"]),
        labUtilization: roomTypeAverage(["Lab"]),
      };
    }).sort((a: any, b: any) => b.avgUtilization - a.avgUtilization);

    const topBusyRooms = [...baseReports]
      .filter((room: any) => Number(room.utilization) > 0)
      .sort((a: any, b: any) => (Number(b.utilization) || 0) - (Number(a.utilization) || 0))
      .slice(0, 5)
      .map((room: any) => ({
        room_id: room.room_id,
        room_number: room.room_number,
        building: room.building,
        block: room.block,
        utilization: room.utilization,
      }));

    const lowestUsageRooms = [...baseReports]
      .filter((room: any) => Number(room.utilization) >= 0)
      .sort((a: any, b: any) => (Number(a.utilization) || 0) - (Number(b.utilization) || 0))
      .slice(0, 5)
      .map((room: any) => ({
        room_id: room.room_id,
        room_number: room.room_number,
        building: room.building,
        block: room.block,
        utilization: room.utilization,
      }));

    const utilizationTrend = [...baseReports]
      .map((room: any) => ({ name: room.room_number, utilization: room.utilization }))
      .sort((a: any, b: any) => (Number(b.utilization) || 0) - (Number(a.utilization) || 0))
      .slice(0, 10);

    const reportByRoomId = new Map(baseReports.map((report: any) => [report.room_id?.toString(), report]));
    const liveOperationalSnapshot = await getCurrentOperationalRoomSnapshot(currentDate, currentTime);
    const liveOperationalRoomById = new Map<string, any>(
      (Array.isArray(liveOperationalSnapshot?.rooms) ? liveOperationalSnapshot.rooms : [])
        .map((room: any): [string, any] => [room.id?.toString() || "", room])
        .filter((entry): entry is [string, any] => !!entry[0])
    );

    const digitalTwinRoomRows = rooms.map((room: any) => {
      const roomKey = room.id?.toString() || "";
      const roomReport = reportByRoomId.get(roomKey);
      const roomSnapshot = liveOperationalRoomById.get(roomKey);
      return {
        id: room.id,
        roomNumber: room.room_number,
        roomType: normalizeRoomTypeValue(room.room_type) || room.room_type || "Room",
        capacity: parseInt(room.capacity, 10) || 0,
        buildingId: room.building_id,
        buildingName: room.building_name,
        blockName: room.block_name,
        floorId: room.floor_id,
        floorName: `Floor ${room.floor_number}`,
        status: roomSnapshot?.status || (isBookableAvailabilityRoom(room) ? "Available" : "Not Bookable"),
        isBookable: roomSnapshot?.availableForBooking ?? isBookableAvailabilityRoom(room),
        currentUsage: roomSnapshot?.currentUsage || "",
        nextAvailableSlot: roomSnapshot?.nextAvailableSlot || (isBookableAvailabilityRoom(room) ? "Available now" : "Not directly bookable"),
        departmentName: roomSnapshot?.departmentName || roomReport?.department || "Unmapped",
      };
    });

    const digitalTwinBuildings = Array.from(
      digitalTwinRoomRows.reduce((acc: Map<string, { buildingId: any; buildingName: string; floors: Map<string, any> }>, room: any) => {
        const buildingKey = room.buildingId?.toString() || room.buildingName;
        if (!acc.has(buildingKey)) {
          acc.set(buildingKey, {
            buildingId: room.buildingId,
            buildingName: room.buildingName,
            floors: new Map<string, any>(),
          });
        }
        const buildingEntry = acc.get(buildingKey)!;
        const floorKey = room.floorId?.toString() || room.floorName;
        if (!buildingEntry.floors.has(floorKey)) {
          buildingEntry.floors.set(floorKey, {
            floorId: room.floorId,
            floorName: room.floorName,
            rooms: [],
          });
        }
        buildingEntry.floors.get(floorKey).rooms.push(room);
        return acc;
      }, new Map())
    )
      .map(([, building]) => ({
        buildingId: building.buildingId,
        buildingName: building.buildingName,
        floors: Array.from(building.floors.values())
          .map((floor: any) => ({
            ...floor,
            rooms: floor.rooms.sort((left: any, right: any) =>
              (left.roomNumber || "").localeCompare((right.roomNumber || ""), undefined, { numeric: true, sensitivity: "base" })
            ),
          }))
          .sort((left: any, right: any) => left.floorName.localeCompare(right.floorName, undefined, { numeric: true, sensitivity: "base" })),
      }))
      .sort((left: any, right: any) => left.buildingName.localeCompare(right.buildingName, undefined, { sensitivity: "base" }));

    const digitalTwinStatusCounts = {
      available: digitalTwinRoomRows.filter((room: any) => room.status === "Available").length,
      occupied: digitalTwinRoomRows.filter((room: any) => room.status === "Occupied").length,
      maintenance: digitalTwinRoomRows.filter((room: any) => room.status === "Maintenance").length,
      eventBooked: digitalTwinRoomRows.filter((room: any) => room.status === "Event Booked").length,
      notBookable: digitalTwinRoomRows.filter((room: any) => room.status === "Not Bookable").length,
    };

    const buildStatusBreakdown = (status: string) => {
      const counts = new Map<string, number>();
      digitalTwinRoomRows
        .filter((room: any) => room.status === status)
        .forEach((room: any) => {
          const category = getDigitalTwinCategoryLabel(room, status);
          counts.set(category, (counts.get(category) || 0) + 1);
        });
      return Array.from(counts.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, undefined, { sensitivity: "base" }));
    };

    const digitalTwinStatusBreakdowns = {
      available: buildStatusBreakdown("Available"),
      occupied: buildStatusBreakdown("Occupied"),
      maintenance: buildStatusBreakdown("Maintenance"),
      eventBooked: buildStatusBreakdown("Event Booked"),
      notBookable: buildStatusBreakdown("Not Bookable"),
    };

    res.json({
      currentDate,
      currentTime,
      stats: {
        totalBuildings: totalBuildings.count,
        availableNow: digitalTwinStatusCounts.available,
        equipmentIssues: equipmentIssues.count,
        pendingBookings: pendingBookings.count,
        scheduledRooms: dayScheduleRoomIds.size,
        activeScheduledRooms: activeScheduleRoomIds.size,
        bookedRooms: activeBookingRoomIds.size,
        occupiedRooms: digitalTwinStatusCounts.occupied + digitalTwinStatusCounts.eventBooked,
        occupiedNow: digitalTwinStatusCounts.occupied,
        eventBookedNow: digitalTwinStatusCounts.eventBooked,
        notBookableRooms: digitalTwinStatusCounts.notBookable,
        recentAlerts,
        currentDate,
        currentTime,
      },
      utilizationTrend,
      schoolReports,
      roomMix,
      topBusyRooms,
      lowestUsageRooms,
      digitalTwinSnapshot: {
        statusCounts: digitalTwinStatusCounts,
        statusBreakdowns: digitalTwinStatusBreakdowns,
        buildings: digitalTwinBuildings,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- VACANCY CHECK ROUTE ---

// Names only: requesters can express preferences without gaining access to
// rooms or equipment records outside their existing access scope.
app.get("/api/booking-filter-options", authenticate, async (_req, res) => {
  try {
    const [catalog, roomTypes, equipment] = await Promise.all([
      db.prepare("SELECT type_name AS name FROM room_type_catalog WHERE LOWER(COALESCE(status, 'active')) = 'active'").all(),
      db.prepare("SELECT DISTINCT room_type AS name FROM rooms WHERE room_type IS NOT NULL AND TRIM(room_type) <> ''").all(),
      db.prepare("SELECT DISTINCT name FROM equipment WHERE name IS NOT NULL AND TRIM(name) <> ''").all(),
    ]);
    const names = (rows: any[]) => Array.from(new Set(rows.map(row => row.name?.toString().trim()).filter(Boolean))).sort((a: any, b: any) => a.localeCompare(b));
    res.json({ roomTypes: names([...(catalog as any[]), ...(roomTypes as any[])]), equipment: names(equipment as any[]) });
  } catch (error: any) {
    res.status(500).json({ error: "Could not load room type and equipment options." });
  }
});

app.get("/api/rooms/vacant", authenticate, async (req, res) => {
    await ensureTemporaryRoomAllocationsTable();
    await refreshTemporaryRoomAllocationStatuses();
    const { date, time, duration, members } = req.query;
  if (!date || !time || !duration) {
    return res.status(400).json({ error: "Date, time, and duration are required" });
  }

  const minimumCapacity = members !== undefined
    ? parseInt(members as string, 10)
    : null;
  if (members !== undefined && (!Number.isInteger(minimumCapacity) || minimumCapacity < 0)) {
    return res.status(400).json({ error: "Members must be a valid non-negative number." });
  }

  if (isPastDateTime(date as string, time as string)) {
    return res.status(400).json({ error: "Past search times are not allowed." });
  }

  const requestedStart = time as string;
  
  // Calculate end time
  const [h, m] = requestedStart.split(':').map(Number);
  const durationMinutes = Math.round((parseFloat(duration as string) || 1) * 60);
  const endDate = new Date();
  endDate.setHours(h, m || 0, 0, 0);
  endDate.setMinutes(endDate.getMinutes() + durationMinutes);
  const requestedEnd = `${endDate.getHours().toString().padStart(2, '0')}:${endDate.getMinutes().toString().padStart(2, '0')}`;

  const scopedRoomIds = await getScopedMappedRoomIdsForUser((req as any).user);
  const snapshot = await getSharedAvailabilitySnapshot({
    date: date as string,
    startTime: requestedStart,
    endTime: requestedEnd,
    minCapacity: minimumCapacity ?? 0,
    includeMaintenanceRooms: false,
    markRecommendedStatus: false,
    visibilityScope: "bookable",
    allowedRoomIds: scopedRoomIds,
  });

    const vacantRooms = snapshot.rooms
      .filter((room: any) => room.availableForBooking)
      .map((room: any) => ({ ...room._sourceRoom, pending_request_count: room.pendingRequestCount }));

    const busyTemporaryAllocations = await db.prepare(`
      SELECT room_id FROM temporary_room_allocations
      WHERE approved_date = ?
        AND status IN ('Upcoming', 'Active')
        AND NOT (end_time <= ? OR start_time >= ?)
    `).all(date, requestedStart, requestedEnd) as any[];
    const busyTemporaryRoomIds = new Set(busyTemporaryAllocations.map((item: any) => item.room_id?.toString()).filter(Boolean));

    res.json(vacantRooms.filter((room: any) => !busyTemporaryRoomIds.has(room?.id?.toString?.() || "")));
  });

app.get(["/api/live-availability", "/api/live-availability/view"], authenticate, async (req, res) => {
  const date = normalizeIsoDate(req.query.date as string);
  const startTime = req.query.startTime?.toString().trim() || "";
  const endTime = req.query.endTime?.toString().trim() || "";
  const campusId = req.query.campusId?.toString().trim() || "";
  const buildingId = req.query.buildingId?.toString().trim() || "";
  const blockId = req.query.blockId?.toString().trim() || "";
  const floorId = req.query.floorId?.toString().trim() || "";
  const departmentId = req.query.departmentId?.toString().trim() || "";
  const roomType = normalizeRoomTypeValue(req.query.roomType);
  const minCapacityRaw = req.query.minCapacity?.toString().trim() || "";
  const equipmentFilter = req.query.equipment?.toString().trim() || "";
  const availableOnly = req.query.availableOnly?.toString() === "1";
  const slotRangeStart = req.query.slotRangeStart?.toString().trim() || "08:00";
  const slotRangeEnd = req.query.slotRangeEnd?.toString().trim() || "17:00";

  if (!date || !startTime || !endTime) {
    return res.status(400).json({ error: "Date, start time, and end time are required." });
  }

  if (![startTime, endTime].every(value => /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value))) {
    return res.status(400).json({ error: "Start and end times must be valid times." });
  }

  if (startTime >= endTime) {
    return res.status(400).json({ error: "End time must be later than start time." });
  }

  if (![slotRangeStart, slotRangeEnd].every(value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)) || slotRangeStart >= slotRangeEnd) {
    return res.status(400).json({ error: "Daily slot range must have valid start and end times, with end after start." });
  }

  const campusNow = getCampusDateTimeParts();
  if (isPastDateTime(date, startTime) && (date < campusNow.date || endTime.slice(0, 5) <= campusNow.time)) {
    return res.status(400).json({ error: "The selected availability window has already ended." });
  }

  const minCapacity = minCapacityRaw ? parseInt(minCapacityRaw, 10) : 0;
  if (minCapacityRaw && (!Number.isInteger(minCapacity) || minCapacity < 0)) {
    return res.status(400).json({ error: "Minimum capacity must be a valid non-negative number." });
  }

  try {
    const restrictedLiveView = req.path === "/api/live-availability/view"
      && !isAdminRole((req as any).user?.role)
      && !["Dean (P&M)", "Deputy Dean (P&M)"].includes(normalizeRoleLabel((req as any).user?.role));
    // Restricted live view is a campus-wide search for bookable shared halls.
    // Other availability endpoints retain their existing department room scope.
    const scopedRoomIds = restrictedLiveView ? null : await getScopedMappedRoomIdsForUser((req as any).user);
    const snapshot = await getSharedAvailabilitySnapshot({
      date,
      startTime,
      endTime,
      campusId,
      buildingId,
      blockId,
      floorId,
      departmentId,
      roomType,
      minCapacity,
      equipmentFilter,
      includeMaintenanceRooms: true,
      markRecommendedStatus: true,
      visibilityScope: "live",
      allowedRoomIds: scopedRoomIds,
      restrictedLiveView,
      slotRangeStart,
      slotRangeEnd,
    });

    const responseRooms = availableOnly
      ? snapshot.rooms.filter((room: any) => room.availableForBooking)
      : snapshot.rooms;

    res.json({
      summary: snapshot.summary,
      recommendedRooms: snapshot.recommendedRooms.map((room: any) => {
        const { _sourceRoom, ...payload } = room;
        return payload;
      }),
      rooms: responseRooms.map((room: any) => {
        const { _sourceRoom, ...payload } = room;
        return payload;
      }),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- USAGE REPORTS & AI SUGGESTIONS ---

app.get("/api/events/search-rooms", authenticate, async (req, res) => {
    await ensureTemporaryRoomAllocationsTable();
    await refreshTemporaryRoomAllocationStatuses();
    const { date, startTime, endTime, strength } = req.query;

  if (!date || !startTime || !endTime || !strength) {
    return res.status(400).json({ error: "Date, start time, end time, and strength are required." });
  }

  if (isPastDateTime(date as string, startTime as string)) {
    return res.status(400).json({ error: "Past event searches are not allowed." });
  }

  if ((startTime as string) >= (endTime as string)) {
    return res.status(400).json({ error: "End time must be later than start time." });
  }

  const targetStrength = parseInt(strength as string, 10);
  if (!Number.isInteger(targetStrength) || targetStrength <= 0) {
    return res.status(400).json({ error: "Strength must be a valid positive number." });
  }

  try {
    const scopedRoomIds = await getScopedMappedRoomIdsForUser((req as any).user);
    const snapshot = await getSharedAvailabilitySnapshot({
      date: date as string,
      startTime: startTime as string,
      endTime: endTime as string,
      minCapacity: 0,
      includeMaintenanceRooms: false,
      markRecommendedStatus: false,
      visibilityScope: "bookable",
      allowedRoomIds: scopedRoomIds,
    });
      const vacantRooms = snapshot.rooms
        .filter((room: any) => room.availableForBooking)
        .map((room: any) => room._sourceRoom);
      const busyTemporaryAllocations = await db.prepare(`
        SELECT room_id FROM temporary_room_allocations
        WHERE approved_date = ?
          AND status IN ('Upcoming', 'Active')
          AND NOT (end_time <= ? OR start_time >= ?)
      `).all(date, startTime, endTime) as any[];
      const busyTemporaryRoomIds = new Set(busyTemporaryAllocations.map((item: any) => item.room_id?.toString()).filter(Boolean));
      const filteredVacantRooms = vacantRooms.filter((room: any) => !busyTemporaryRoomIds.has(room?.id?.toString?.() || ""));

      // 5. Find single room options
      const singleOptions = filteredVacantRooms
        .filter(r => r.capacity >= targetStrength)
        .sort((a, b) => a.capacity - b.capacity); // Closest fit first

    // 6. Find multi-room options if no single room is large enough or as alternatives
    const multiOptions: any[] = [];
    if (singleOptions.length === 0) {
        const sortedVacant = [...filteredVacantRooms].sort((a, b) => b.capacity - a.capacity);
      let currentCapacity = 0;
      const combination = [];
      for (const r of sortedVacant) {
        combination.push(r);
        currentCapacity += r.capacity;
        if (currentCapacity >= targetStrength) break;
      }
      if (currentCapacity >= targetStrength) {
        multiOptions.push({
          rooms: combination,
          totalCapacity: currentCapacity,
          proximityScore: 100
        });
      }
    }

    res.json({ singleOptions, multiOptions });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/reports/utilization", authenticate, async (req, res) => {
  try {
    const getQueryValue = (key: string) => req.query?.[key]?.toString().trim() || "";
    const reportType = getQueryValue("reportType");
    const dateFrom = getQueryValue("dateFrom");
    const dateTo = getQueryValue("dateTo");
    const campusFilter = getQueryValue("campus");
    const buildingFilter = getQueryValue("building");
    const blockFilter = getQueryValue("block");
    const floorFilter = getQueryValue("floor");
    const departmentFilter = getQueryValue("department");
    const yearFilter = getQueryValue("year");
    const semesterFilter = getQueryValue("semester");
    const sectionFilter = getQueryValue("section");
    const roomFilter = getQueryValue("room");
    const roomTypeFilter = getQueryValue("roomType");
    const bookingStatusFilter = getQueryValue("bookingStatus");
    const flagFilter = getQueryValue("flag");
    const bookingStatusOptions = [
      "Pending",
      "HOD Recommended",
      "Awaiting Alternative Response",
      "Clarification Required",
      "Waitlisted",
      "No Room Available",
      "Approved",
      "Postponed",
      "Rejected",
    ];
    const shouldApplyBookingDateScope = Boolean(dateFrom || dateTo) && (reportType === "booking_approvals" || reportType === "booking_lifecycle" || !!bookingStatusFilter);
    const matchesFilterValue = (value: any, expected: string) =>
      !expected || value?.toString().trim().toLowerCase() === expected.trim().toLowerCase();
    const dateMatches = (dates: string[] = []) => {
      if (!dateFrom && !dateTo) return true;
      return dates.some((date) => {
        if (!date) return false;
        if (dateFrom && date < dateFrom) return false;
        if (dateTo && date > dateTo) return false;
        return true;
      });
    };

    const rooms = await db.prepare(`
      SELECT r.*, pr.room_number as parent_room_number, bld.name as building_name, b.name as block_name, f.floor_number, c.name as campus_name
      FROM rooms r
      LEFT JOIN rooms pr ON r.parent_room_id = pr.id
      LEFT JOIN floors f ON r.floor_id = f.id
      LEFT JOIN blocks b ON f.block_id = b.id
      LEFT JOIN buildings bld ON b.building_id = bld.id
      LEFT JOIN campuses c ON bld.campus_id = c.id
    `).all() as any[];
    const schedules = await db.prepare("SELECT * FROM schedules").all() as any[];
    const bookings = await db.prepare("SELECT * FROM bookings WHERE status = 'Approved'").all() as any[];
    const allBookings = await db.prepare("SELECT * FROM bookings").all() as any[];
    const maintenance = await db.prepare("SELECT * FROM maintenance").all() as any[];
    const departments = await db.prepare("SELECT * FROM departments").all() as any[];
    const schools = await db.prepare("SELECT * FROM schools").all() as any[];
    const allocations = await db.prepare(`
      SELECT room_id, department_id, school_id, id
      FROM department_allocations
      ORDER BY id DESC
    `).all() as any[];

    const calculateHours = (start: string, end: string) => {
      if (!start || !end) return 0;
      const [h1, m1] = start.split(':').map(Number);
      const [h2, m2] = end.split(':').map(Number);
      return (h2 + m2 / 60) - (h1 + m1 / 60);
    };

    const latestAllocationByRoom = new Map<string, any>();
    allocations.forEach((allocation) => {
      const roomKey = allocation.room_id?.toString();
      if (roomKey && !latestAllocationByRoom.has(roomKey)) {
        latestAllocationByRoom.set(roomKey, allocation);
      }
    });

    const baseReports = rooms.map(room => {
      const roomSchedules = schedules.filter(s => idsEqual(s.room_id, room.id));
      const roomBookings = bookings.filter(b => idsEqual(b.room_id, room.id));
      const allRoomBookings = allBookings.filter(b => idsEqual(b.room_id, room.id));
      const allocation = latestAllocationByRoom.get(room.id?.toString());
      const inferredDepartmentCounts = new Map<number, number>();
      [...roomSchedules, ...allRoomBookings].forEach((entry: any) => {
        if (!entry.department_id) return;
        inferredDepartmentCounts.set(entry.department_id, (inferredDepartmentCounts.get(entry.department_id) || 0) + 1);
      });
      const inferredDepartmentId = Array.from(inferredDepartmentCounts.entries())
        .sort((a, b) => b[1] - a[1])[0]?.[0];
      const resolvedDepartmentId = allocation?.department_id || inferredDepartmentId || null;
      const department = departments.find(dept => dept.id === resolvedDepartmentId);
      const resolvedSchoolId = allocation?.school_id || department?.school_id || null;
      const school = schools.find(item => item.id === resolvedSchoolId);
      const maintenanceIssues = maintenance.filter(item => idsEqual(item.room_id, room.id) && item.status !== "Completed").length;

      const scheduledHours = roomSchedules.reduce((acc, s) => acc + calculateHours(s.start_time, s.end_time), 0);
      const bookedHours = roomBookings.reduce((acc, b) => {
        const h = calculateHours(b.start_time, b.end_time);
        return acc + h;
      }, 0);
      
      const totalUsedHours = scheduledHours + bookedHours;
      const availableHours = 72; // Assuming 12h * 6 days
      const utilization = (totalUsedHours / availableHours) * 100;
      const yearTags = Array.from(new Set(roomSchedules
        .map(schedule => {
          const normalizedYear = normalizeYearOfStudyKey(schedule?.year_of_study);
          if (normalizedYear) return normalizedYear;
          const semesterNumber = parseSemesterNumber(schedule?.semester);
          return semesterNumber ? Math.ceil(semesterNumber / 2).toString() : "";
        })
        .filter(Boolean)))
        .sort((a, b) => Number(a) - Number(b));
      const semesterTags = Array.from(new Set(roomSchedules
        .map(schedule => normalizeSemesterKey(schedule?.semester))
        .filter(Boolean)))
        .map(tag => tag === "odd" ? "Odd" : tag === "even" ? "Even" : tag)
        .sort((a, b) => a.localeCompare(b));
      const sectionTags = Array.from(new Set(roomSchedules
        .map(schedule => schedule?.section?.toString().trim())
        .filter(Boolean)))
        .sort((a, b) => a.localeCompare(b));

      return {
        room_id: room.id,
        room_number: room.room_number,
        campus: room.campus_name,
        building: room.building_name,
        block: room.block_name,
        floor_number: room.floor_number,
        department_id: resolvedDepartmentId,
        department: department?.name || "Unmapped",
        school: school?.name || "Unmapped",
        room_type: room.room_type,
        room_name: room.room_name,
        parent_room_id: room.parent_room_id,
        parent_room_number: room.parent_room_number,
        room_layout: room.room_layout,
        sub_room_count: room.sub_room_count,
        room_section_name: room.room_section_name,
        usage_category: room.usage_category,
        is_bookable: room.is_bookable,
        lab_name: room.lab_name,
        restroom_type: room.restroom_type,
        capacity: room.capacity,
        status: room.status,
        maintenanceIssues,
        utilization: Math.min(100, Math.round(utilization)),
        totalUsedHours: Math.round(totalUsedHours * 10) / 10,
        scheduledHours: Math.round(scheduledHours * 10) / 10,
        bookedHours: Math.round(bookedHours * 10) / 10,
        bookingStatuses: Array.from(new Set(allRoomBookings.map(booking => booking.status).filter(Boolean))),
        bookingDates: allRoomBookings.map(booking => booking.date).filter(Boolean),
        approvedBookingDates: roomBookings.map(booking => booking.date).filter(Boolean),
        scheduleCount: roomSchedules.length,
        yearTags,
        semesterTags,
        sectionTags,
        flags: [
          utilization < 20 ? "Underused" : null,
          utilization > 80 ? "Overused" : null,
          maintenanceIssues > 0 ? "Maintenance Risk" : null,
          !department ? "Department Unmapped" : null,
        ].filter(Boolean)
      };
    });

    const filterOptions = {
      campuses: Array.from(new Set(baseReports.map(report => report.campus).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
      buildings: Array.from(new Set(baseReports.map(report => report.building).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
      blocks: Array.from(new Set(baseReports.map(report => report.block).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
      floors: Array.from(new Set(baseReports.map(report => report.floor_number).filter((floor) => floor !== undefined && floor !== null)))
        .sort((a: any, b: any) => Number(a) - Number(b)),
      departments: Array.from(new Set([
        ...departments.map((department: any) => department?.name),
        ...baseReports.map(report => report.department),
      ].filter(Boolean))).sort((a, b) => a.localeCompare(b)),
      years: Array.from(new Set(baseReports.flatMap(report => report.yearTags || []))).sort((a: any, b: any) => Number(a) - Number(b)),
      semesters: Array.from(new Set(baseReports.flatMap(report => report.semesterTags || []))).sort((a, b) => a.localeCompare(b)),
      sections: Array.from(new Set(baseReports.flatMap(report => report.sectionTags || []))).sort((a, b) => a.localeCompare(b)),
      rooms: Array.from(new Set(baseReports.map(report => report.room_number?.toString().trim()).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })),
      roomTypes: Array.from(new Set(baseReports.map(report => report.room_type).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
      flags: Array.from(new Set(baseReports.flatMap(report => report.flags || []).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    };

    const reports = baseReports.filter((report) => {
      const bookingDates = bookingStatusFilter === "Approved" ? report.approvedBookingDates : report.bookingDates;
      if (shouldApplyBookingDateScope && !dateMatches(bookingDates || [])) return false;
      if (!matchesFilterValue(report.campus, campusFilter)) return false;
      if (!matchesFilterValue(report.building, buildingFilter)) return false;
      if (!matchesFilterValue(report.block, blockFilter)) return false;
      if (floorFilter && report.floor_number?.toString() !== floorFilter) return false;
      if (!matchesFilterValue(report.department, departmentFilter)) return false;
      if (yearFilter && !(report.yearTags || []).includes(yearFilter)) return false;
      if (semesterFilter && !(report.semesterTags || []).includes(semesterFilter)) return false;
      if (sectionFilter && !(report.sectionTags || []).includes(sectionFilter)) return false;
      if (roomFilter && report.room_number?.toString().trim() !== roomFilter) return false;
      if (!matchesFilterValue(report.room_type, roomTypeFilter)) return false;
      if (bookingStatusFilter && !(report.bookingStatuses || []).includes(bookingStatusFilter)) return false;
      if (flagFilter && !(report.flags || []).includes(flagFilter)) return false;
      if (reportType === "underused" && !(report.flags || []).includes("Underused")) return false;
      if (reportType === "overused" && !(report.flags || []).includes("Overused")) return false;
      if (reportType === "maintenance_impact" && report.maintenanceIssues <= 0 && report.status !== "Maintenance") return false;
      if (reportType === "department_allocation" && report.department === "Unmapped") return false;
      if (reportType === "booking_approvals" && !(report.bookingStatuses || []).length) return false;
      return true;
    });

    const buildingReports = Array.from(new Set(reports.map(report => report.building))).map(building => {
      const buildingRooms = reports.filter(report => report.building === building);
      const avgUtilization = buildingRooms.reduce((acc, report) => acc + report.utilization, 0) / (buildingRooms.length || 1);
      return {
        name: building,
        roomCount: buildingRooms.length,
        avgUtilization: Math.round(avgUtilization),
        maintenanceIssues: buildingRooms.reduce((acc, report) => acc + report.maintenanceIssues, 0)
      };
    });

    const filteredRoomIds = new Set(reports.map(report => report.room_id?.toString()).filter(Boolean));
    const filteredAllBookings = allBookings.filter((booking) => {
      if (!filteredRoomIds.has(booking.room_id?.toString())) return false;
      const bookingDate = booking.date?.toString();
      if (dateFrom && (!bookingDate || bookingDate < dateFrom)) return false;
      if (dateTo && (!bookingDate || bookingDate > dateTo)) return false;
      return true;
    });
    const bookingStatusReports = bookingStatusOptions.map(status => ({
      name: status,
      count: filteredAllBookings.filter(booking => booking.status === status).length
    }));

    // Aggregate by Department
    const deptReports = departments.map(dept => {
      const deptRooms = reports.filter(r => r.department_id === dept.id);
      const totalUtilization = deptRooms.reduce((acc, r) => acc + r.utilization, 0);
      const avgUtilization = deptRooms.length > 0 ? totalUtilization / deptRooms.length : 0;

      return {
        name: dept.name,
        school_id: dept.school_id,
        school: schools.find(school => school.id === dept.school_id)?.name || "Unmapped",
        avgUtilization: Math.round(avgUtilization),
        roomCount: deptRooms.length
      };
    }).filter(report => report.roomCount > 0);

    // Aggregate by School (room-weighted, only schools that actually have mapped rooms)
    const schoolReports = Array.from(new Set(reports.map(report => report.school).filter(s => s && s !== "Unmapped"))).map((schoolName) => {
      const schoolRooms = reports.filter(report => report.school === schoolName);
      const deptCount = new Set(
        schoolRooms
          .map(report => report.department)
          .filter((departmentName) => departmentName && departmentName !== "Unmapped")
      ).size;
      const totalUtilization = schoolRooms.reduce((acc, report) => acc + report.utilization, 0);
      const avgUtilization = schoolRooms.length > 0 ? totalUtilization / schoolRooms.length : 0;

      return {
        name: schoolName,
        avgUtilization: Math.round(avgUtilization),
        deptCount,
        roomCount: schoolRooms.length,
      };
    }).sort((a, b) => b.avgUtilization - a.avgUtilization);

    res.json({ roomReports: reports, deptReports, schoolReports, buildingReports, bookingStatusReports, filterOptions });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/digital-twin/live-data", authenticate, async (_req, res) => {
  try {
    const { date: currentDate, time: currentTime } = getCampusDateTimeParts();
    const [maintenance, schedules, bookings, equipment] = await Promise.all([
      db.prepare(`
        SELECT id, room_id, status
        FROM maintenance
        WHERE room_id IS NOT NULL
      `).all(),
      db.prepare(`
        SELECT
          id,
          room_id,
          department_id,
          program,
          specialization,
          section,
          course_code,
          course_name,
          faculty,
          day_of_week,
          start_time,
          end_time,
          year_of_study,
          semester
        FROM schedules
      `).all(),
      db.prepare(`
        SELECT
          id,
          room_id,
          department_id,
          date,
          start_time,
          end_time,
          status,
          event_name
        FROM bookings
      `).all(),
      db.prepare(`
        SELECT room_id, name
        FROM equipment
        WHERE room_id IS NOT NULL
      `).all(),
    ]);
    const liveOperationalSnapshot = await getCurrentOperationalRoomSnapshot(currentDate, currentTime);

    res.json({
      currentDate,
      currentTime,
      maintenance: Array.isArray(maintenance) ? maintenance : [],
      schedules: Array.isArray(schedules) ? schedules : [],
      bookings: Array.isArray(bookings) ? bookings : [],
      equipment: Array.isArray(equipment) ? equipment : [],
      liveRooms: Array.isArray(liveOperationalSnapshot?.rooms) ? liveOperationalSnapshot.rooms : [],
      liveSummary: liveOperationalSnapshot?.summary || null,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- ANALYTICS ENDPOINTS ---

app.get("/api/analytics/utilization-trends", authenticate, async (req, res) => {
  try {
    const rooms = await db.prepare("SELECT id, room_number FROM rooms").all() as any[];
    const schedules = await db.prepare("SELECT room_id, start_time, end_time FROM schedules").all() as any[];
    const bookings = await db.prepare("SELECT room_id, start_time, end_time FROM bookings WHERE status = 'Approved'").all() as any[];

    const calculateHours = (start: string, end: string) => {
      if (!start || !end) return 0;
      const [h1, m1] = start.split(':').map(Number);
      const [h2, m2] = end.split(':').map(Number);
      return (h2 + m2 / 60) - (h1 + m1 / 60);
    };

    const data = rooms.map(room => {
      const sHours = schedules.filter(s => idsEqual(s.room_id, room.id)).reduce((acc, s) => acc + calculateHours(s.start_time, s.end_time), 0);
      const bHours = bookings.filter(b => idsEqual(b.room_id, room.id)).reduce((acc, b) => acc + calculateHours(b.start_time, b.end_time), 0);
      const total = sHours + bHours;
      const utilization = Math.min(100, Math.round((total / 72) * 100)); // 72h week
      return { name: room.room_number, utilization };
    });

    res.json(data.sort((a, b) => b.utilization - a.utilization).slice(0, 10));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/analytics/booking-frequency", authenticate, async (req, res) => {
  try {
    const data = await db.prepare(`
      SELECT bld.name as name, COUNT(*) as count 
      FROM bookings bk
      JOIN rooms r ON bk.room_id = r.id
      JOIN floors f ON r.floor_id = f.id
      JOIN blocks b ON f.block_id = b.id
      JOIN buildings bld ON b.building_id = bld.id
      GROUP BY bld.name
    `).all();
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

async function healInfrastructureHierarchy() {
  const campus = await db.prepare("SELECT * FROM campuses LIMIT 1").get();
  let defaultCampusId = campus?.id;
  if (!defaultCampusId) {
    const info = await db.prepare("INSERT INTO campuses (campus_id, name, location, description) VALUES (?, ?, ?, ?)").run('CAMPUS-1', 'Default Campus', 'Default Location', 'Auto-healed campus');
    defaultCampusId = Number(info.lastInsertRowid);
  }

  // Buildings
  const buildings = await db.prepare("SELECT * FROM buildings").all();
  for (const b of buildings) {
    const exists = await db.prepare("SELECT 1 FROM campuses WHERE id = ?").get(b.campus_id);
    if (!exists) {
      await db.prepare("UPDATE buildings SET campus_id = ? WHERE id = ?").run(defaultCampusId, b.id);
    }
  }
  const buildingCheck = await db.prepare("SELECT * FROM buildings LIMIT 1").get();
  let defaultBuildingId = buildingCheck?.id;
  if (!defaultBuildingId) {
    const info = await db.prepare("INSERT INTO buildings (building_id, campus_id, name, description) VALUES (?, ?, ?, ?)").run('BUILD-1', defaultCampusId, 'Default Building', 'Auto-healed building');
    defaultBuildingId = Number(info.lastInsertRowid);
  }

  // Blocks
  const blocks = await db.prepare("SELECT * FROM blocks").all();
  for (const bl of blocks) {
    const exists = await db.prepare("SELECT 1 FROM buildings WHERE id = ?").get(bl.building_id);
    if (!exists) {
      await db.prepare("UPDATE blocks SET building_id = ? WHERE id = ?").run(defaultBuildingId, bl.id);
    }
  }
  const blockCheck = await db.prepare("SELECT * FROM blocks LIMIT 1").get();
  let defaultBlockId = blockCheck?.id;
  if (!defaultBlockId) {
    const info = await db.prepare("INSERT INTO blocks (block_id, building_id, name, description) VALUES (?, ?, ?, ?)").run('BLOCK-1', defaultBuildingId, 'Default Block', 'Auto-healed block');
    defaultBlockId = Number(info.lastInsertRowid);
  }

  // Floors
  const floors = await db.prepare("SELECT * FROM floors").all();
  for (const f of floors) {
    const exists = await db.prepare("SELECT 1 FROM blocks WHERE id = ?").get(f.block_id);
    if (!exists) {
      await db.prepare("UPDATE floors SET block_id = ? WHERE id = ?").run(defaultBlockId, f.id);
    }
  }
  const floorCheck = await db.prepare("SELECT * FROM floors LIMIT 1").get();
  let defaultFloorId = floorCheck?.id;
  if (!defaultFloorId) {
    const info = await db.prepare("INSERT INTO floors (floor_id, block_id, floor_number, description) VALUES (?, ?, ?, ?)").run('FLR-1', defaultBlockId, 1, 'Auto-healed floor');
    defaultFloorId = Number(info.lastInsertRowid);
  }

  // Rooms
  const rooms = await db.prepare("SELECT * FROM rooms").all();
  for (const r of rooms) {
    const exists = await db.prepare("SELECT 1 FROM floors WHERE id = ?").get(r.floor_id);
    if (!exists) {
      await db.prepare("UPDATE rooms SET floor_id = ? WHERE id = ?").run(defaultFloorId, r.id);
    }
  }
  const roomCheck = await db.prepare("SELECT * FROM rooms LIMIT 1").get();
  if (!roomCheck) {
    await db.prepare("INSERT INTO rooms (room_id, room_number, floor_id, room_type, capacity) VALUES (?, ?, ?, ?, ?)").run('ROOM-1', '101', defaultFloorId, 'Lecture', 40);
  }

  return {
    status: 'healed',
    campus: defaultCampusId,
    building: defaultBuildingId,
    block: defaultBlockId,
    floor: defaultFloorId,
  };
}

app.get('/api/health', async (_req, res) => {
  const databaseConfigured = Boolean(databaseUrl) || databaseProvider.trim().toLowerCase() === "sqlite";
  if (dbInitializationError || !db) {
    return res.status(200).json({
      ok: false,
      databaseConfigured,
      databaseConnected: false,
      databaseProvider: databaseProvider || (databaseUrl ? "postgres" : "sqlite"),
      database: null,
      databaseError: dbInitializationError || "Database client is not initialized.",
      geminiConfigured: Boolean(GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  }

  try {
    await db.prepare("SELECT 1").get();
    res.json({
      ok: true,
      databaseConfigured,
      databaseConnected: true,
      databaseProvider: db.dialect,
      database: db.dialect,
      geminiConfigured: Boolean(GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(200).json({
      ok: false,
      databaseConfigured,
      databaseConnected: false,
      databaseProvider: db.dialect,
      database: db.dialect,
      databaseError: err?.code || err?.message || "Database health check failed.",
      geminiConfigured: Boolean(GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  }
});

app.get('/api/health/heal', authenticate, async (req, res) => {
  try {
    const healed = await healInfrastructureHierarchy();
    res.json({ success: true, healed });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export async function startServer() {
  startTemporaryAllocationStatusScheduler();
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        watch: {
          ignored: ["**/camera-streams/**"],
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const startPort = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  let currentPort = isNaN(startPort) ? 3000 : startPort;

  const launchServer = () => {
    const server = app.listen(currentPort, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${currentPort}`);
    });

    server.on("error", (err: any) => {
      if (err.code === "EADDRINUSE") {
        console.warn(`Port ${currentPort} already in use. Trying ${currentPort + 1}...`);
        currentPort += 1;
        if (currentPort > 3100) {
          console.error("No free port available between 3000 and 3100. Exiting.");
          process.exit(1);
        }
        launchServer();
      } else {
        console.error("Server error:", err);
        process.exit(1);
      }
    });
  };

  launchServer();
}

const isDirectExecution = process.argv[1]
  ? path.resolve(process.argv[1]) === __filename
  : false;

if (isDirectExecution) {
  startServer();
}

export default app;
