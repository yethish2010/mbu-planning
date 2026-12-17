--
-- PostgreSQL database dump
--


-- Dumped from database version 18.3
-- Dumped by pg_dump version 18.3

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

-- Drop existing tables to allow clean re-import
DROP TABLE IF EXISTS public.notification_reads, public.reset_tokens, public.batch_room_allocations, public.academic_calendars, public.schedules, public.department_allocations, public.equipment, public.maintenance, public.bookings, public.rooms, public.timing_profiles, public.floors, public.blocks, public.buildings, public.departments, public.schools, public.campuses, public.users, public.notifications CASCADE;
DROP SEQUENCE IF EXISTS public.academic_calendars_id_seq, public.batch_room_allocations_id_seq, public.blocks_id_seq, public.bookings_id_seq, public.buildings_id_seq, public.campuses_id_seq, public.department_allocations_id_seq, public.departments_id_seq, public.equipment_id_seq, public.floors_id_seq, public.maintenance_id_seq, public.notifications_id_seq, public.reset_tokens_id_seq, public.rooms_id_seq, public.schedules_id_seq, public.schools_id_seq, public.timing_profiles_id_seq, public.users_id_seq CASCADE;

--
-- Name: academic_calendars; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.academic_calendars (
    id integer NOT NULL,
    calendar_id text NOT NULL,
    school_id integer NOT NULL,
    department_id integer NOT NULL,
    program text,
    batch text,
    specialization text,
    academic_year text,
    year_of_study text,
    semester text,
    timing_profile_id integer,
    event_type text,
    title text NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    status text DEFAULT 'Upcoming'::text,
    notes text
);


--
-- Name: academic_calendars_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.academic_calendars_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: academic_calendars_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.academic_calendars_id_seq OWNED BY public.academic_calendars.id;


--
-- Name: batch_room_allocations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.batch_room_allocations (
    id integer NOT NULL,
    allocation_id text NOT NULL,
    academic_calendar_id integer,
    school_id integer NOT NULL,
    department_id integer NOT NULL,
    room_id integer NOT NULL,
    program text,
    batch text,
    specialization text,
    academic_year text,
    year_of_study text,
    semester text,
    start_date date NOT NULL,
    end_date date NOT NULL,
    allocation_mode text DEFAULT 'Shared'::text,
    allocation_pattern text DEFAULT 'Single Room'::text,
    split_group_id text,
    room_type text,
    capacity integer,
    status text DEFAULT 'Planned'::text,
    notes text
);


--
-- Name: batch_room_allocations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.batch_room_allocations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: batch_room_allocations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.batch_room_allocations_id_seq OWNED BY public.batch_room_allocations.id;


--
-- Name: blocks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blocks (
    id integer NOT NULL,
    block_id text NOT NULL,
    building_id integer NOT NULL,
    name text NOT NULL,
    planned_floor_count integer DEFAULT 0,
    first_floor_number integer DEFAULT 0,
    description text
);


--
-- Name: blocks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.blocks_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: blocks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.blocks_id_seq OWNED BY public.blocks.id;


--
-- Name: bookings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bookings (
    id integer NOT NULL,
    request_id text NOT NULL,
    faculty_name text NOT NULL,
    department_id integer,
    event_name text,
    student_count integer,
    room_type text,
    room_id integer,
    equipment_required text,
    purpose text,
    notes text,
    date date,
    start_time text,
    end_time text,
    status text DEFAULT 'Pending'::text,
    recommended_by text,
    decided_by text,
    request_group_id text,
    purpose_type text DEFAULT 'Non-Academic'::text,
    timing_override integer DEFAULT 0
);


--
-- Name: bookings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bookings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bookings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bookings_id_seq OWNED BY public.bookings.id;


--
-- Name: buildings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.buildings (
    id integer NOT NULL,
    building_id text NOT NULL,
    campus_id integer NOT NULL,
    name text NOT NULL,
    structure_type text DEFAULT 'direct'::text,
    planned_block_count integer DEFAULT 0,
    planned_floor_count integer DEFAULT 0,
    first_floor_number integer DEFAULT 0,
    description text
);


--
-- Name: buildings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.buildings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: buildings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.buildings_id_seq OWNED BY public.buildings.id;


--
-- Name: campuses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.campuses (
    id integer NOT NULL,
    campus_id text NOT NULL,
    name text NOT NULL,
    location text,
    description text
);


--
-- Name: campuses_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.campuses_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: campuses_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.campuses_id_seq OWNED BY public.campuses.id;


--
-- Name: department_allocations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.department_allocations (
    id integer NOT NULL,
    school_id integer NOT NULL,
    department_id integer NOT NULL,
    room_id integer NOT NULL,
    semester text,
    room_type text,
    capacity integer
);


--
-- Name: department_allocations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.department_allocations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: department_allocations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.department_allocations_id_seq OWNED BY public.department_allocations.id;


--
-- Name: departments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.departments (
    id integer NOT NULL,
    department_id text NOT NULL,
    name text NOT NULL,
    school_id integer NOT NULL,
    type text,
    description text
);


--
-- Name: departments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.departments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: departments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.departments_id_seq OWNED BY public.departments.id;


--
-- Name: equipment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment (
    id integer NOT NULL,
    equipment_id text NOT NULL,
    room_id integer NOT NULL,
    type text NOT NULL,
    name text NOT NULL,
    installation_date date,
    condition text,
    maintenance_status text
);


--
-- Name: equipment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.equipment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: equipment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.equipment_id_seq OWNED BY public.equipment.id;


--
-- Name: floors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.floors (
    id integer NOT NULL,
    floor_id text NOT NULL,
    block_id integer NOT NULL,
    floor_number integer NOT NULL,
    description text
);


--
-- Name: floors_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.floors_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: floors_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.floors_id_seq OWNED BY public.floors.id;


--
-- Name: maintenance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.maintenance (
    id integer NOT NULL,
    maintenance_id text NOT NULL,
    room_id integer NOT NULL,
    equipment_name text,
    issue_description text,
    reported_date date,
    assigned_staff text,
    status text DEFAULT 'Pending'::text
);


--
-- Name: maintenance_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.maintenance_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: maintenance_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.maintenance_id_seq OWNED BY public.maintenance.id;


--
-- Name: notification_reads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notification_reads (
    notification_id integer NOT NULL,
    user_id integer NOT NULL,
    read_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id integer NOT NULL,
    target_role text,
    target_name text,
    target_department text,
    title text NOT NULL,
    message text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notifications_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: notifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notifications_id_seq OWNED BY public.notifications.id;


--
-- Name: reset_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reset_tokens (
    id integer NOT NULL,
    email text NOT NULL,
    token text NOT NULL,
    expires_at timestamp without time zone NOT NULL
);


--
-- Name: reset_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.reset_tokens_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: reset_tokens_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.reset_tokens_id_seq OWNED BY public.reset_tokens.id;


--
-- Name: rooms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rooms (
    id integer NOT NULL,
    room_id text NOT NULL,
    room_number text NOT NULL,
    floor_id integer NOT NULL,
    parent_room_id integer,
    room_layout text DEFAULT 'Normal'::text,
    sub_room_count integer,
    room_section_name text,
    usage_category text,
    is_bookable integer DEFAULT 1,
    room_type text NOT NULL,
    lab_name text,
    restroom_type text,
    capacity integer NOT NULL,
    accessibility text,
    status text DEFAULT 'Available'::text,
    room_aliases text,
    room_name text
);


--
-- Name: rooms_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.rooms_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: rooms_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.rooms_id_seq OWNED BY public.rooms.id;


--
-- Name: schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schedules (
    id integer NOT NULL,
    schedule_id text NOT NULL,
    department_id integer,
    course_code text,
    course_name text,
    faculty text,
    room_id integer,
    day_of_week text,
    start_time text,
    end_time text,
    student_count integer,
    room_label text,
    section text,
    specialization text,
    program text,
    semester text,
    year_of_study text,
    import_status text,
    review_note text,
    schedule_code text,
    source_file text,
    session_group_id text
);


--
-- Name: schedules_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.schedules_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: schedules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.schedules_id_seq OWNED BY public.schedules.id;


--
-- Name: schools; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schools (
    id integer NOT NULL,
    school_id text NOT NULL,
    name text NOT NULL,
    type text,
    description text
);


--
-- Name: schools_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.schools_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: schools_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.schools_id_seq OWNED BY public.schools.id;


--
-- Name: timing_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.timing_profiles (
    id integer NOT NULL,
    profile_id text NOT NULL,
    profile_name text NOT NULL,
    school_id integer,
    department_id integer,
    program text,
    specialization text,
    academic_year text,
    year_of_study text,
    semester text,
    section text,
    working_days text,
    slot_pattern text NOT NULL,
    notes text
);


--
-- Name: timing_profiles_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.timing_profiles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: timing_profiles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.timing_profiles_id_seq OWNED BY public.timing_profiles.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    full_name text NOT NULL,
    employee_id text NOT NULL,
    department text,
    designation text,
    role text NOT NULL,
    email text NOT NULL,
    mobile_number text,
    password text NOT NULL,
    responsibilities text,
    access_limits text,
    access_paths text,
    force_password_change integer DEFAULT 0,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    school text,
    access_type text,
    access_scope text
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: academic_calendars id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_calendars ALTER COLUMN id SET DEFAULT nextval('public.academic_calendars_id_seq'::regclass);


--
-- Name: batch_room_allocations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.batch_room_allocations ALTER COLUMN id SET DEFAULT nextval('public.batch_room_allocations_id_seq'::regclass);


--
-- Name: blocks id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks ALTER COLUMN id SET DEFAULT nextval('public.blocks_id_seq'::regclass);


--
-- Name: bookings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings ALTER COLUMN id SET DEFAULT nextval('public.bookings_id_seq'::regclass);


--
-- Name: buildings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buildings ALTER COLUMN id SET DEFAULT nextval('public.buildings_id_seq'::regclass);


--
-- Name: campuses id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campuses ALTER COLUMN id SET DEFAULT nextval('public.campuses_id_seq'::regclass);


--
-- Name: department_allocations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.department_allocations ALTER COLUMN id SET DEFAULT nextval('public.department_allocations_id_seq'::regclass);


--
-- Name: departments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.departments ALTER COLUMN id SET DEFAULT nextval('public.departments_id_seq'::regclass);


--
-- Name: equipment id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment ALTER COLUMN id SET DEFAULT nextval('public.equipment_id_seq'::regclass);


--
-- Name: floors id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.floors ALTER COLUMN id SET DEFAULT nextval('public.floors_id_seq'::regclass);


--
-- Name: maintenance id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance ALTER COLUMN id SET DEFAULT nextval('public.maintenance_id_seq'::regclass);


--
-- Name: notifications id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications ALTER COLUMN id SET DEFAULT nextval('public.notifications_id_seq'::regclass);


--
-- Name: reset_tokens id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reset_tokens ALTER COLUMN id SET DEFAULT nextval('public.reset_tokens_id_seq'::regclass);


--
-- Name: rooms id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms ALTER COLUMN id SET DEFAULT nextval('public.rooms_id_seq'::regclass);


--
-- Name: schedules id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules ALTER COLUMN id SET DEFAULT nextval('public.schedules_id_seq'::regclass);


--
-- Name: schools id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schools ALTER COLUMN id SET DEFAULT nextval('public.schools_id_seq'::regclass);


--
-- Name: timing_profiles id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.timing_profiles ALTER COLUMN id SET DEFAULT nextval('public.timing_profiles_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Data for Name: academic_calendars; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: batch_room_allocations; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: blocks; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.blocks VALUES (1, 'BLDG-001-BLOCK-A', 1, 'North', 0, 0, 'Classrooms,Labs and Examination Section');
INSERT INTO public.blocks VALUES (2, 'BLDG-001-BLOCK-B', 1, 'West', 0, 0, 'Classrooms,Labs and Faculty Rooms');
INSERT INTO public.blocks VALUES (3, 'BLDG-001-BLOCK-C', 1, 'East', 0, 0, 'Classrooms and Faculty Rooms');
INSERT INTO public.blocks VALUES (4, 'BLK-2-MAIN', 2, 'Pharmacy', 0, 0, 'Direct floors for this building');
INSERT INTO public.blocks VALUES (5, 'BLK-3-MAIN', 3, 'MNS', 0, 0, 'Direct floors for this building');
INSERT INTO public.blocks VALUES (6, 'BLK-4-MAIN', 4, 'MAV', 0, 0, 'Direct floors for this building');
INSERT INTO public.blocks VALUES (7, 'BLK-5-MAIN', 5, 'NAB', 0, 0, 'Direct floors for this building');


--
-- Data for Name: bookings; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: buildings; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.buildings VALUES (1, 'BLDG-001', 1, 'M-Plaza', 'blocks', 3, 0, 0, 'Central acedamic building');
INSERT INTO public.buildings VALUES (2, 'BLDG-002', 1, 'Pharmacy', 'direct', 0, 0, 0, 'Pharmacy acedamic building');
INSERT INTO public.buildings VALUES (3, 'BLDG-003', 1, 'MNS', 'direct', 0, 0, 0, 'MNS acedamic building');
INSERT INTO public.buildings VALUES (4, 'BLDG-004', 1, 'MAV', 'direct', 0, 0, 0, 'MAV acedamic building');
INSERT INTO public.buildings VALUES (5, 'BLDG-005', 1, 'NAB', 'direct', 0, 0, 0, 'NAB acedamic building');


--
-- Data for Name: campuses; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.campuses VALUES (1, 'CAMPUS-001', 'University Campus', 'A.Rangampeta', 'Primary academic campus');


--
-- Data for Name: department_allocations; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.department_allocations VALUES (19, 7, 46, 121, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (13, 7, 46, 191, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (14, 7, 46, 218, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (18, 7, 46, 223, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (60, 7, 46, 213, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (25, 7, 46, 125, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (20, 7, 46, 245, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (47, 7, 46, 296, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (53, 7, 46, 100, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (48, 7, 46, 58, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (41, 7, 46, 129, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (62, 7, 46, 191, 'Odd', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (17, 7, 46, 226, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (16, 7, 46, 195, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (49, 7, 46, 562, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (32, 7, 46, 46, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (58, 7, 46, 211, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (51, 7, 46, 91, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (45, 7, 46, 352, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (12, 7, 46, 233, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (64, 7, 46, 195, 'Odd', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (57, 7, 46, 47, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (23, 7, 46, 214, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (15, 7, 46, 234, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (31, 7, 46, 542, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (42, 7, 46, 351, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (65, 7, 46, 190, 'Odd', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (61, 7, 46, 234, 'Odd', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (24, 7, 46, 39, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (21, 7, 46, 196, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (40, 7, 46, 178, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (29, 7, 46, 374, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (33, 7, 46, 219, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (22, 7, 46, 110, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (63, 7, 46, 126, 'Odd', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (27, 7, 46, 349, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (37, 7, 46, 126, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (44, 7, 46, 189, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (46, 7, 46, 334, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (50, 7, 46, 88, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (11, 7, 46, 190, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (54, 7, 46, 97, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (38, 7, 46, 166, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (59, 7, 46, 212, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (35, 7, 46, 42, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (55, 7, 46, 128, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (34, 7, 46, 346, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (36, 7, 46, 203, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (28, 7, 46, 559, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (56, 7, 46, 99, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (30, 7, 46, 40, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (52, 7, 46, 44, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (39, 7, 46, 167, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (43, 7, 46, 188, 'Even', 'Classroom', 70);
INSERT INTO public.department_allocations VALUES (26, 7, 46, 130, 'Even', 'Classroom', 70);


--
-- Data for Name: departments; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.departments VALUES (1, 'DEPT-ACC', 'Accounts', 1, 'Administrative', 'Accounts');
INSERT INTO public.departments VALUES (2, 'DEPT-AB', 'Activity Based Courses', 1, 'Support', 'Activity Based Courses');
INSERT INTO public.departments VALUES (3, 'DEPT-ADMIN', 'Administration', 1, 'Administrative', 'Administration (Electrical, Plumbing, Carpentry, Masonry)');
INSERT INTO public.departments VALUES (4, 'DEPT-ADMISSIONS', 'Admissions', 1, 'Administrative', 'Admissions');
INSERT INTO public.departments VALUES (5, 'DEPT-CDC', 'Career Development Center', 1, 'Support', 'Training and Placement');
INSERT INTO public.departments VALUES (6, 'DEPT-LIB', 'Central Library', 1, 'Support', 'Central Library');
INSERT INTO public.departments VALUES (7, 'DEPT-STORES', 'Central Stores', 1, 'Support', 'Central Stores');
INSERT INTO public.departments VALUES (8, 'DEPT-CNSTR', 'CONSTRUCTION', 1, 'Support', 'Construction');
INSERT INTO public.departments VALUES (9, 'DEPT-DUMMY', 'dummy', 1, 'Support', 'dummy');
INSERT INTO public.departments VALUES (10, 'DEPT-ESTABLISHMENT', 'Establishment', 1, 'Administrative', 'Establishment');
INSERT INTO public.departments VALUES (11, 'DEPT-ESTATE', 'Estate', 1, 'Support', 'Estate (Gardening, Security, Attenders)');
INSERT INTO public.departments VALUES (12, 'DEPT-EXAMS', 'EXAMS', 1, 'Administrative', 'MBU EXAMINATION SECTION');
INSERT INTO public.departments VALUES (13, 'DEPT-IQAC', 'IQAC - Internal Quality Assurance Cell', 1, 'Administrative', 'Internal Quality Assurance Cell');
INSERT INTO public.departments VALUES (14, 'DEPT-MBU-HR', 'MBU-HUMAN RESOURCES', 1, 'Administrative', 'MBU-HUMAN RESOURCES');
INSERT INTO public.departments VALUES (15, 'DEPT-NETWORK', 'NETWORK', 1, 'Support', 'NETWORK');
INSERT INTO public.departments VALUES (16, 'DEPT-RES', 'RESEARCH', 1, 'Research', 'RESEARCH');
INSERT INTO public.departments VALUES (17, 'DEPT-SK', 'Smart Kitchen', 1, 'Support', 'Smart Kitchen');
INSERT INTO public.departments VALUES (18, 'DEPT-SVET', 'Sree Vidyanikethan Educational Trust', 1, 'Administrative', 'Sree Vidyanikethan Educational Trust');
INSERT INTO public.departments VALUES (19, 'DEPT-STUD-RECORDS', 'Student Records', 1, 'Support', 'Student Records');
INSERT INTO public.departments VALUES (20, 'DEPT-TP', 'Topgun', 1, 'Support', 'Topgun');
INSERT INTO public.departments VALUES (21, 'DEPT-TRANSPORT', 'Transport', 1, 'Support', 'Transport');
INSERT INTO public.departments VALUES (22, 'DEPT-FA', 'Film Academy', 3, 'Academic', 'Film Academy');
INSERT INTO public.departments VALUES (23, 'DEPT-AECO', 'Agricultural Economics and Agribusiness', 4, 'Academic', 'Agricultural Economics and Agribusiness');
INSERT INTO public.departments VALUES (24, 'DEPT-AENG', 'Agricultural Engineering', 4, 'Academic', 'Agricultural Engineering');
INSERT INTO public.departments VALUES (25, 'DEPT-ENTO', 'Agricultural Entomology', 4, 'Academic', 'Agricultural Entomology');
INSERT INTO public.departments VALUES (26, 'DEPT-AEXTN', 'Agricultural Extension', 4, 'Academic', 'Agricultural Extension');
INSERT INTO public.departments VALUES (27, 'DEPT-AG', 'Agriculture', 4, 'Academic', 'Agriculture');
INSERT INTO public.departments VALUES (28, 'DEPT-AGRO', 'Agronomy', 4, 'Academic', 'Agronomy');
INSERT INTO public.departments VALUES (29, 'DEPT-GPB', 'Genetics and Plant Breeding', 4, 'Academic', 'Genetics and Plant Breeding');
INSERT INTO public.departments VALUES (30, 'DEPT-HORT', 'Horticulture', 4, 'Academic', 'Horticulture');
INSERT INTO public.departments VALUES (31, 'DEPT-MATH', 'Mathematics and Agricultural Statistics', 4, 'Academic', 'Mathematics and Agricultural Statistics');
INSERT INTO public.departments VALUES (32, 'DEPT-PIC', 'Pisciculture', 4, 'Academic', 'Pisciculture');
INSERT INTO public.departments VALUES (33, 'DEPT-PATH', 'Plant Pathology', 4, 'Academic', 'Plant Pathology');
INSERT INTO public.departments VALUES (34, 'DEPT-PPHY', 'Plant Physiology', 4, 'Academic', 'Plant Physiology');
INSERT INTO public.departments VALUES (35, 'DEPT-SEC', 'Sericulture', 4, 'Academic', 'Sericulture');
INSERT INTO public.departments VALUES (36, 'DEPT-SSAC', 'Soil Science and Agricultural Chemistry', 4, 'Academic', 'Soil Science and Agricultural Chemistry');
INSERT INTO public.departments VALUES (37, 'DEPT-DE', 'Design', 5, 'Academic', 'Design');
INSERT INTO public.departments VALUES (38, 'DEPT-FNA', 'Fine Arts', 5, 'Academic', 'Fine Arts');
INSERT INTO public.departments VALUES (39, 'DEPT-COM', 'Commerce', 6, 'Academic', 'Commerce');
INSERT INTO public.departments VALUES (40, 'DEPT-ECO', 'Economics', 6, 'Academic', 'Economics');
INSERT INTO public.departments VALUES (41, 'DEPT-HM', 'Hotel Management', 6, 'Academic', 'Hotel Management');
INSERT INTO public.departments VALUES (42, 'DEPT-MGMT', 'Management', 6, 'Academic', 'Management');
INSERT INTO public.departments VALUES (43, 'DEPT-MARK', 'Marketing', 6, 'Academic', 'Marketing');
INSERT INTO public.departments VALUES (44, 'DEPT-AI-AND-ML', 'Artificial Intelligence and Machine Learning', 7, 'Academic', 'Artificial Intelligence and Machine Learning');
INSERT INTO public.departments VALUES (45, 'DEPT-CA', 'Computer Applications', 7, 'Academic', 'Computer Applications');
INSERT INTO public.departments VALUES (46, 'DEPT-CSE', 'Computer Science and Engineering', 7, 'Academic', 'Computer Science and Engineering');
INSERT INTO public.departments VALUES (47, 'DEPT-IT', 'Computer Science and Information Technology', 7, 'Academic', 'Computer Science and Information Technology');
INSERT INTO public.departments VALUES (48, 'DEPT-CS', 'Cyber Security', 7, 'Academic', 'Cyber Security');
INSERT INTO public.departments VALUES (49, 'DEPT-DS', 'Data Science', 7, 'Academic', 'Data Science');
INSERT INTO public.departments VALUES (50, 'DEPT-CE', 'Civil Engineering', 8, 'Academic', 'Civil Engineering');
INSERT INTO public.departments VALUES (51, 'DEPT-EEE', 'Electrical and Electronics Engineering', 8, 'Academic', 'Electrical and Electronics Engineering');
INSERT INTO public.departments VALUES (52, 'DEPT-ECE', 'Electronics and Communication Engineering', 8, 'Academic', 'Electronics and Communication Engineering');
INSERT INTO public.departments VALUES (53, 'DEPT-EIE', 'Electronics and Instrumentation Engineering', 8, 'Academic', 'Electronics and Instrumentation Engineering');
INSERT INTO public.departments VALUES (54, 'DEPT-FRESHMEN', 'Freshmen', 8, 'Academic', 'Freshmen');
INSERT INTO public.departments VALUES (55, 'DEPT-ME', 'Mechanical Engineering', 8, 'Academic', 'Mechanical Engineering');
INSERT INTO public.departments VALUES (56, 'DEPT-POLYTECH', 'Polytechnic', 14, 'Academic', 'Polytechnic');
INSERT INTO public.departments VALUES (57, 'DEPT-B-AND-CS', 'Biological & Chemical  Sciences', 9, 'Academic', 'Biological & Chemical  Sciences');
INSERT INTO public.departments VALUES (58, 'DEPT-ENG', 'English', 9, 'Academic', 'English');
INSERT INTO public.departments VALUES (59, 'DEPT-LG', 'Languages', 9, 'Academic', 'Languages');
INSERT INTO public.departments VALUES (60, 'DEPT-LS', 'Library Sciences', 9, 'Academic', 'Library Sciences');
INSERT INTO public.departments VALUES (61, 'DEPT-MMS', 'Mathematical Sciences', 9, 'Academic', 'Mathematical Sciences');
INSERT INTO public.departments VALUES (62, 'DEPT-PED', 'Physical Education', 9, 'Academic', 'Physical Education');
INSERT INTO public.departments VALUES (63, 'DEPT-SS', 'Social Sciences', 9, 'Academic', 'Social Sciences');
INSERT INTO public.departments VALUES (64, 'DEPT-MS', 'Media Studies', 10, 'Academic', 'Media Studies');
INSERT INTO public.departments VALUES (65, 'DEPT-NUR', 'Nursing', 11, 'Academic', 'Nursing');
INSERT INTO public.departments VALUES (66, 'DEPT-CCT', 'Critical Care and Technology', 12, 'Academic', 'Critical Care and Technology');
INSERT INTO public.departments VALUES (67, 'DEPT-DF-AND-LS', 'Dental, Forensics and Laboratory Sciences', 12, 'Academic', 'Dental, Forensics and Laboratory Sciences');
INSERT INTO public.departments VALUES (68, 'DEPT-FH-AND-CR', 'Food Science, Health, Psychology and Clinical Research', 12, 'Academic', 'Food Science, Health, Psychology and Clinical Research');
INSERT INTO public.departments VALUES (69, 'DEPT-OP-AND-IS', 'Optometry and Imaging Science', 12, 'Academic', 'Optometry and Imaging Science');
INSERT INTO public.departments VALUES (70, 'DEPT-PAS', 'Paramedical and Allied Sciences', 12, 'Academic', 'Paramedical and Allied Sciences');
INSERT INTO public.departments VALUES (71, 'DEPT-PT', 'Physiotherapy', 12, 'Academic', 'Physiotherapy');
INSERT INTO public.departments VALUES (72, 'DEPT-PA', 'Pharmaceutical Analysis', 13, 'Academic', 'Pharmaceutical Analysis');
INSERT INTO public.departments VALUES (73, 'DEPT-PC', 'Pharmaceutical Chemistry', 13, 'Academic', 'Pharmaceutical Chemistry');
INSERT INTO public.departments VALUES (74, 'DEPT-PH', 'Pharmaceutics', 13, 'Academic', 'Pharmaceutics');
INSERT INTO public.departments VALUES (75, 'DEPT-PG', 'Pharmacognosy', 13, 'Academic', 'Pharmacognosy');
INSERT INTO public.departments VALUES (76, 'DEPT-PL', 'Pharmacology', 13, 'Academic', 'Pharmacology');
INSERT INTO public.departments VALUES (77, 'DEPT-BPH', 'Pharmacy', 13, 'Academic', 'Pharmacy');
INSERT INTO public.departments VALUES (78, 'DEPT-PP', 'Pharmacy Practice', 13, 'Academic', 'Pharmacy Practice');


--
-- Data for Name: equipment; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: floors; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.floors VALUES (1, 'BLDG-001-BLOCK-A-N-B1', 1, -1, 'Basement 1 - Basement for North Block');
INSERT INTO public.floors VALUES (2, 'BLDG-001-BLOCK-A-N-G', 1, 0, 'Ground Floor - Basement for North Block');
INSERT INTO public.floors VALUES (3, 'BLDG-001-BLOCK-A-N-F1', 1, 1, 'Floor 1 - Basement for North Block');
INSERT INTO public.floors VALUES (4, 'BLDG-001-BLOCK-A-N-F2', 1, 2, 'Floor 2 - Basement for North Block');
INSERT INTO public.floors VALUES (5, 'BLDG-001-BLOCK-A-W-B1', 2, -1, 'Basement 1 - Basement for West Block');
INSERT INTO public.floors VALUES (6, 'BLDG-001-BLOCK-A-W-G', 2, 0, 'Ground Floor - Basement for West Block');
INSERT INTO public.floors VALUES (7, 'BLDG-001-BLOCK-A-W-F1', 2, 1, 'Floor 1 - Basement for West Block');
INSERT INTO public.floors VALUES (8, 'BLDG-001-BLOCK-A-E-B1', 3, -1, 'Basement 1 - Basement for East Block');
INSERT INTO public.floors VALUES (9, 'BLDG-001-BLOCK-A-E-G', 3, 0, 'Ground Floor - Basement for East Block');
INSERT INTO public.floors VALUES (10, 'BLDG-002-G', 4, 0, 'Ground Floor - Direct floors for Pharmacy');
INSERT INTO public.floors VALUES (11, 'BLDG-002-F1', 4, 1, 'Floor 1 - Direct floors for Pharmacy');
INSERT INTO public.floors VALUES (12, 'BLDG-002-F2', 4, 2, 'Floor 2 - Direct floors for Pharmacy');
INSERT INTO public.floors VALUES (13, 'BLDG-003-G', 5, 0, 'Ground Floor - Direct floors for MNS');
INSERT INTO public.floors VALUES (14, 'BLDG-003-F1', 5, 1, 'Floor 1 - Direct floors for MNS');
INSERT INTO public.floors VALUES (15, 'BLDG-003-F2', 5, 2, 'Floor 2 - Direct floors for MNS');
INSERT INTO public.floors VALUES (16, 'BLDG-003-F3', 5, 3, 'Floor 3 - Direct floors for MNS');
INSERT INTO public.floors VALUES (17, 'BLDG-003-F4', 5, 4, 'Floor 4 - Direct floors for MNS');
INSERT INTO public.floors VALUES (18, 'BLDG-004-G', 6, 0, 'Ground Floor - Direct floors for MAV');
INSERT INTO public.floors VALUES (19, 'BLDG-004-F1', 6, 1, 'Floor 1 - Direct floors for MAV');
INSERT INTO public.floors VALUES (20, 'BLDG-004-F2', 6, 2, 'Floor 2 - Direct floors for MAV');
INSERT INTO public.floors VALUES (21, 'BLDG-004-F3', 6, 3, 'Floor 3 - Direct floors for MAV');
INSERT INTO public.floors VALUES (22, 'BLDG-004-F4', 6, 4, 'Floor 4 - Direct floors for MAV');
INSERT INTO public.floors VALUES (23, 'BLDG-005-B1', 7, -1, 'Basement 1 - Direct floors for NAB');
INSERT INTO public.floors VALUES (24, 'BLDG-005-G', 7, 0, 'Ground Floor - Direct floors for NAB');
INSERT INTO public.floors VALUES (25, 'BLDG-005-F1', 7, 1, 'Floor 1 - Direct floors for NAB');
INSERT INTO public.floors VALUES (26, 'BLDG-005-F2', 7, 2, 'Floor 2 - Direct floors for NAB');
INSERT INTO public.floors VALUES (27, 'BLDG-005-F3', 7, 3, 'Floor 3 - Direct floors for NAB');


--
-- Data for Name: maintenance; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: notification_reads; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: reset_tokens; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: rooms; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.rooms VALUES (1, 'ROOM-101', '101', 5, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (2, 'ROOM-102', '102', 5, NULL, 'Split Parent', 3, 'Parent room 102', 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (3, 'ROOM-102-A', '102-A', 5, 2, 'Split Child', NULL, 'IC Applications Lab - I', 'Lab Work', 1, 'Lab', 'IC Applications Lab - I', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (4, 'ROOM-102-B', '102-B', 5, 2, 'Split Child', NULL, 'IC Applications Lab - II', 'Lab Work', 1, 'Lab', 'IC Applications Lab - II', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (5, 'ROOM-102-C', '102-C', 5, 2, 'Split Child', NULL, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (6, 'ROOM-103-AND-104', '103 & 104', 5, NULL, 'Shared Room', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (7, 'ROOM-105', '105', 5, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'DC Machines Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (8, 'ROOM-106', '106', 5, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (9, 'ROOM-107', '107', 1, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (10, 'ROOM-108', '108', 1, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (11, 'ROOM-109', '109', 1, NULL, 'Split Parent', 5, 'Lab Main Entrance', 'Access', 0, 'Entrance', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (12, 'ROOM-109-A', '109-A', 1, 11, 'Split Child', NULL, 'Electrical Circuits Lab', 'Lab Work', 1, 'Lab', 'Electrical Circuits Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (13, 'ROOM-109-B', '109-B', 1, 11, 'Split Child', NULL, 'Network Analysis & Circuit Lab', 'Lab Work', 1, 'Lab', 'Network Analysis & Circuit Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (14, 'ROOM-109-C', '109-C', 1, 11, 'Split Child', NULL, 'Power Electronics & Drives Lab', 'Lab Work', 1, 'Lab', 'Power Electronics & Drives Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (15, 'ROOM-109-D', '109-D', 1, 11, 'Split Child', NULL, 'Switch-gear & Production Lab', 'Utility', 0, 'Utility', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (16, 'ROOM-109-E', '109-E', 1, 11, 'Split Child', NULL, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (17, 'ROOM-110', '110', 1, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Simulation Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (18, 'ROOM-111', '111', 1, NULL, 'Normal', NULL, NULL, 'Dining', 0, 'Cafeteria', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (19, 'ROOM-112', '112', 1, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (20, 'ROOM-113', '113', 1, NULL, 'Split Parent', 2, 'Parent room 113', 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (21, 'ROOM-113-A', '113-A', 1, 20, 'Split Child', NULL, 'AC Machines Lab', 'Lab Work', 1, 'Lab', 'AC Machines Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (22, 'ROOM-113-B', '113-B', 1, 20, 'Split Child', NULL, 'Power Systems Lab', 'Lab Work', 1, 'Lab', 'Power Systems Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (23, 'ROOM-114', '114', 1, NULL, 'Normal', NULL, NULL, 'Examination', 0, 'Examination Section', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (24, 'ROOM-115', '115', 1, NULL, 'Normal', NULL, NULL, 'Examination', 0, 'Examination Section', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (25, 'ROOM-116', '116', 1, NULL, 'Split Parent', 2, 'Parent room 116', 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (26, 'ROOM-116-A', '116-A', 1, 25, 'Split Child', NULL, 'Exam Section (COE Office)', 'Examination', 0, 'Examination Section', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (27, 'ROOM-116-B', '116-B', 1, 25, 'Split Child', NULL, 'Exam Section (COE Office)', 'Examination', 0, 'Examination Section', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (28, 'ROOM-117', '117', 1, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (29, 'ROOM-118', '118', 1, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (30, 'ROOM-119', '119', 1, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Emergency Exit', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (31, 'ROOM-120', '120', 1, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Utility', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (32, 'ROOM-121', '121', 1, NULL, 'Normal', NULL, NULL, 'Examination', 0, 'Examination Section', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (33, 'ROOM-122', '122', 1, NULL, 'Normal', NULL, NULL, 'Examination', 0, 'Examination Section', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (34, 'ROOM-123', '123', 1, NULL, 'Split Parent', 2, 'Class Room', 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (35, 'ROOM-123-A', '123-A', 1, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (36, 'ROOM-123-B', '123-B', 1, 34, 'Split Child', NULL, 'Exercise Therapy Lab', 'Lab Work', 1, 'Lab', 'Exercise Therapy Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (37, 'ROOM-123-C', '123-C', 1, 34, 'Split Child', NULL, 'Class Room', 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (38, 'ROOM-124', '124', 8, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (39, 'ROOM-125', '125', 8, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (40, 'ROOM-126', '126', 8, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (41, 'ROOM-127', '127', 8, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (42, 'ROOM-128', '128', 8, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (43, 'ROOM-129-AND-130', '129 & 130', 8, NULL, 'Shared Room', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (44, 'ROOM-131', '131', 8, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (45, 'ROOM-132', '132', 8, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (46, 'ROOM-133', '133', 8, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (47, 'ROOM-134', '134', 8, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (48, 'ROOM-201', '201', 6, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (49, 'ROOM-202', '202', 6, NULL, 'Split Parent', 3, 'Parent room 202', 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (50, 'ROOM-202-A', '202-A', 6, 49, 'Split Child', NULL, 'Enbedded Systems Lab', 'Lab Work', 1, 'Lab', 'Enbedded Systems Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (51, 'ROOM-202-B', '202-B', 6, 49, 'Split Child', NULL, 'E-CAD Lab', 'Lab Work', 1, 'Lab', 'E-CAD Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (52, 'ROOM-202-C', '202-C', 6, 49, 'Split Child', NULL, 'Antena Lab', 'Lab Work', 1, 'Lab', 'Antena Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (53, 'ROOM-203', '203', 6, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Nano Electronics Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (54, 'ROOM-204', '204', 6, NULL, 'Split Parent', 1, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (55, 'ROOM-204-A', '204-A', 6, 54, 'Split Child', NULL, 'ECE HOD', 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (56, 'ROOM-205', '205', 6, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (57, 'ROOM-206', '206', 6, NULL, 'Normal', NULL, NULL, 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (58, 'ROOM-207', '207', 6, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (59, 'ROOM-208', '208', 6, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (60, 'ROOM-209', '209', 2, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (61, 'ROOM-210', '210', 2, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (62, 'ROOM-211', '211', 2, NULL, 'Split Parent', 8, 'Parent room 211', 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (129, 'ROOM-331', '331', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (63, 'ROOM-211-RL1', '211-RL1', 2, 62, 'Split Child', NULL, 'Research Lab-1', 'Lab Work', 1, 'Research Lab', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (64, 'ROOM-211-RL2', '211-RL2', 2, 62, 'Split Child', NULL, 'Research Lab-2', 'Lab Work', 1, 'Research Lab', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (65, 'ROOM-211-RL3', '211-RL3', 2, 62, 'Split Child', NULL, 'Research Lab-3', 'Lab Work', 1, 'Research Lab', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (66, 'ROOM-211-RL4', '211-RL4', 2, 62, 'Split Child', NULL, 'Research Lab-4', 'Lab Work', 1, 'Research Lab', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (67, 'ROOM-211-RL5', '211-RL5', 2, 62, 'Split Child', NULL, 'Research Lab-5', 'Lab Work', 1, 'Research Lab', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (68, 'ROOM-211-A', '211-A', 2, 62, 'Split Child', NULL, 'Research Lab-6', 'Lab Work', 1, 'Research Lab', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (69, 'ROOM-211-B', '211-B', 2, 62, 'Split Child', NULL, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (70, 'ROOM-211-C', '211-C', 2, 62, 'Split Child', NULL, 'Store Room', 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (71, 'ROOM-212', '212', 2, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Exit', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (72, 'ROOM-213', '213', 2, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Emergency Exit', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (73, 'ROOM-214', '214', 2, NULL, 'Split Parent', 4, 'CSE HOD', 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (74, 'ROOM-214-A', '214-A', 2, 73, 'Split Child', NULL, 'AI Lab', 'Lab Work', 1, 'Lab', 'AI Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (75, 'ROOM-214-B', '214-B', 2, 73, 'Split Child', NULL, 'Dats Science Lab', 'Lab Work', 1, 'Lab', 'Dats Science Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (76, 'ROOM-214-C', '214-C', 2, 73, 'Split Child', NULL, 'Data Warehousing & Data Mining Lab', 'Lab Work', 1, 'Lab', 'Data Warehousing & Data Mining Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (77, 'ROOM-214-D', '214-D', 2, 73, 'Split Child', NULL, 'DBMS Lab', 'Lab Work', 1, 'Lab', 'DBMS Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (78, 'ROOM-215', '215', 2, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Emergency Exit', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (79, 'ROOM-216', '216', 2, NULL, 'Split Parent', 3, 'Parent room 216', 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (80, 'ROOM-216-E', '216-E', 2, 79, 'Split Child', NULL, 'Python Programming Lab', 'Lab Work', 1, 'Lab', 'Python Programming Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (81, 'ROOM-216-F', '216-F', 2, 79, 'Split Child', NULL, 'Open Source Tools Lab', 'Lab Work', 1, 'Lab', 'Open Source Tools Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (82, 'ROOM-216-G', '216-G', 2, 79, 'Split Child', NULL, 'Computer Lab (Empty)', 'Lab Work', 1, 'Computer Lab', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (83, 'ROOM-217', '217', 2, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Emergency Exit', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (84, 'ROOM-218-A', '218-A', 2, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Smart Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (85, 'ROOM-219', '219', 2, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'OLE Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (86, 'ROOM-219-A', '219-A', 2, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (87, 'ROOM-220', '220', 9, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (88, 'ROOM-221', '221', 9, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (89, 'ROOM-222', '222', 9, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (90, 'ROOM-223', '223', 9, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (91, 'ROOM-224', '224', 9, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (92, 'ROOM-225', '225', 9, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (93, 'ROOM-226', '226', 9, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Records Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (94, 'ROOM-227', '227', 9, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Dean Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (95, 'ROOM-228', '228', 9, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (96, 'ROOM-229', '229', 9, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (97, 'ROOM-230', '230', 9, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (98, 'ROOM-231-AND-232', '231 & 232', 9, NULL, 'Shared Room', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (99, 'ROOM-233', '233', 9, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (100, 'ROOM-301', '301', 7, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (101, 'ROOM-302', '302', 7, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (102, 'ROOM-303', '303', 7, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Digital Systems Design Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (103, 'ROOM-304', '304', 7, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Simulation Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (104, 'ROOM-305', '305', 7, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Project Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (105, 'ROOM-306', '306', 7, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (106, 'ROOM-307', '307', 7, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (107, 'ROOM-308', '308', 7, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'RF Circuit Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (108, 'ROOM-309', '309', 7, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Analog & Digital Communication Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (109, 'ROOM-310', '310', 7, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Microwave Engineering Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (110, 'ROOM-311', '311', 7, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (111, 'ROOM-312', '312', 3, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (112, 'ROOM-313', '313', 3, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (113, 'ROOM-314', '314', 3, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (114, 'ROOM-315', '315', 3, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Utility', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (115, 'ROOM-316', '316', 3, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'BEEE Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (116, 'ROOM-317', '317', 3, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Digital Signal Processing Lab', NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (117, 'ROOM-318', '318', 3, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Exit', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (118, 'ROOM-319', '319', 3, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Entrance', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (119, 'ROOM-320', '320', 3, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Emergency Exit', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (120, 'ROOM-321', '321', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (121, 'ROOM-322', '322', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (122, 'ROOM-323', '323', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (123, 'ROOM-324', '324', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (124, 'ROOM-325-AND-326', '325 & 326', 3, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (125, 'ROOM-327', '327', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (126, 'ROOM-328', '328', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (127, 'ROOM-329', '329', 3, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (128, 'ROOM-330', '330', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (130, 'ROOM-332', '332', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (131, 'ROOM-333', '333', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (132, 'ROOM-334', '334', 3, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (133, 'ROOM-335', '335', 3, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (134, 'ROOM-336', '336', 3, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (135, 'ROOM-350', '350', 4, NULL, 'Normal', NULL, NULL, 'Security', 0, 'Security Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (136, 'ROOM-351-AND-352', '351 & 352', 4, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Exam Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (137, 'ROOM-353', '353', 4, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Exam Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (138, 'ROOM-354-AND-355', '354 & 355', 4, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Exam Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (139, 'ROOM-401', '401', 13, NULL, 'Normal', NULL, NULL, 'Healthcare', 0, 'Medical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (140, 'ROOM-402', '402', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (141, 'ROOM-403', '403', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (142, 'ROOM-404', '404', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (143, 'ROOM-405', '405', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Physics Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (144, 'ROOM-406', '406', 13, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (145, 'ROOM-407', '407', 13, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (146, 'ROOM-408', '408', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (147, 'ROOM-410', '410', 13, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (148, 'ROOM-411', '411', 13, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (149, 'ROOM-412', '412', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Physics Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (150, 'ROOM-413', '413', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Chemistry Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (151, 'ROOM-414', '414', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Physics Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (152, 'ROOM-415', '415', 13, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (153, 'ROOM-416', '416', 13, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (154, 'ROOM-417', '417', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Chemistry Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (155, 'ROOM-418', '418', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Chemistry Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (156, 'ROOM-419', '419', 13, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (157, 'ROOM-420', '420', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Nutrition Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (158, 'ROOM-421', '421', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Adult Health Nursing/Advanced Nursing Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (159, 'ROOM-422', '422', 13, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (160, 'ROOM-423', '423', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (161, 'ROOM-424', '424', 13, NULL, 'Normal', NULL, NULL, 'Healthcare', 0, 'Medical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (162, 'ROOM-425', '425', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Electrotheraphy Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (163, 'ROOM-426', '426', 13, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (164, 'ROOM-501', '501', 14, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (165, 'ROOM-502', '502', 14, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Dean Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (166, 'ROOM-503', '503', 14, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (167, 'ROOM-504', '504', 14, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (168, 'ROOM-505', '505', 14, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (169, 'ROOM-506', '506', 14, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (170, 'ROOM-507-AND-508', '507 & 508', 14, NULL, 'Shared Room', NULL, NULL, 'Lab Work', 1, 'Language Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (171, 'ROOM-509', '509', 14, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (172, 'ROOM-510', '510', 14, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (173, 'ROOM-511', '511', 14, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (174, 'ROOM-512', '512', 14, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (175, 'ROOM-513', '513', 14, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (176, 'ROOM-514', '514', 14, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (177, 'ROOM-515', '515', 14, NULL, 'Normal', NULL, NULL, 'Healthcare', 0, 'Medical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (178, 'ROOM-516', '516', 14, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (179, 'ROOM-517', '517', 14, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (180, 'ROOM-518', '518', 14, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (181, 'ROOM-519-AND-520', '519 & 520', 14, NULL, 'Inside Parent', 1, 'Seminar Hall', 'Teaching', 1, 'Seminar Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (182, 'ROOM-521', '521', 14, 181, 'Inside Child', NULL, 'Store Room', 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (183, 'ROOM-522', '522', 14, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Nursing Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (184, 'ROOM-523', '523', 14, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Nursing Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (185, 'ROOM-524', '524', 14, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (186, 'ROOM-601', '601', 15, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (187, 'ROOM-602', '602', 15, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Dean Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (188, 'ROOM-603', '603', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (189, 'ROOM-604', '604', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (190, 'ROOM-605', '605', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (191, 'ROOM-606', '606', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (192, 'ROOM-607', '607', 15, NULL, 'Normal', NULL, NULL, 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (193, 'ROOM-608', '608', 15, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (194, 'ROOM-609', '609', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (195, 'ROOM-610', '610', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (196, 'ROOM-611', '611', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (197, 'ROOM-612', '612', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (198, 'ROOM-613', '613', 15, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (199, 'ROOM-614', '614', 15, NULL, 'Normal', NULL, NULL, 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (200, 'ROOM-615', '615', 15, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (201, 'ROOM-616', '616', 15, NULL, 'Normal', NULL, NULL, 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (202, 'ROOM-617', '617', 15, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (203, 'ROOM-618', '618', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (204, 'ROOM-619', '619', 15, NULL, 'Inside Parent', 1, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (205, 'ROOM-620', '620', 15, 204, 'Inside Child', NULL, 'Store Room', 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (206, 'ROOM-621', '621', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (207, 'ROOM-622', '622', 15, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (208, 'ROOM-623', '623', 15, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (209, 'ROOM-701', '701', 16, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (210, 'ROOM-702', '702', 16, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (211, 'ROOM-703', '703', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (212, 'ROOM-704', '704', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (213, 'ROOM-705', '705', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (214, 'ROOM-706', '706', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (215, 'ROOM-707', '707', 16, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (216, 'ROOM-708', '708', 16, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (217, 'ROOM-709', '709', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (218, 'ROOM-710', '710', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (219, 'ROOM-711', '711', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (220, 'ROOM-712', '712', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (221, 'ROOM-713', '713', 16, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (222, 'ROOM-714', '714', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (223, 'ROOM-715', '715', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (224, 'ROOM-716', '716', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (225, 'ROOM-717', '717', 16, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (226, 'ROOM-718', '718', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (227, 'ROOM-719', '719', 16, NULL, 'Inside Parent', 1, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (228, 'ROOM-720', '720', 16, 227, 'Inside Child', NULL, 'Store Room', 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (229, 'ROOM-721', '721', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (230, 'ROOM-722', '722', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (231, 'ROOM-723', '723', 16, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (232, 'ROOM-801', '801', 16, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (233, 'ROOM-802', '802', 17, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (234, 'ROOM-803', '803', 17, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (235, 'ROOM-804-805-806-AND-807', '804, 805, 806 & 807', 17, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Auditorium', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (236, 'ROOM-808', '808', 17, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (237, 'ROOM-809', '809', 17, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (238, 'ROOM-810', '810', 17, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (239, 'ROOM-811', '811', 17, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Class Room converted as Lab - No (Skill Lab Dialysis & Radiology)', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (240, 'ROOM-812', '812', 17, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Class Room converted as Lab - No (Skill Lab Optometry)', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (241, 'ROOM-813', '813', 17, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Lab (Skill Lab Dialysis & Radiology)', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (242, 'ROOM-814', '814', 17, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Lab (Skill Lab Optometry)', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (243, 'ROOM-815', '815', 17, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (244, 'ROOM-816', '816', 17, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (245, 'ROOM-817', '817', 17, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (246, 'ROOM-818', '818', 17, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (247, 'ROOM-819', '819', 17, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Class Room converted as Lab - No (Physiology & Pathology Lab)', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (248, 'ROOM-820', '820', 17, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (249, 'ROOM-821', '821', 17, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Faculty Room to be converted as Lab (Skill Lab Emergency Medicine)', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (250, 'ROOM-822', '822', 17, NULL, 'Inside Parent', 1, 'Class Room converted as Lab - Not (Skill Lab Anaesthesia & Cardiology)', 'Lab Work', 1, 'Lab', 'Class Room converted as Lab - Not (Skill Lab Anaesthesia & Cardiology)', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (251, 'ROOM-823', '823', 17, 250, 'Inside Child', NULL, 'Store Room', 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (252, 'ROOM-824', '824', 17, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (253, 'ROOM-825', '825', 17, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (254, 'ROOM-826', '826', 17, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (255, 'ROOM-1701', '1701', 18, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (256, 'ROOM-1702', '1702', 18, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (257, 'ROOM-1703', '1703', 18, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (258, 'ROOM-1704', '1704', 18, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (259, 'ROOM-1705', '1705', 18, NULL, 'Normal', NULL, NULL, 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (260, 'ROOM-1706', '1706', 18, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (261, 'ROOM-1707', '1707', 18, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (262, 'ROOM-1708', '1708', 18, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (263, 'ROOM-1709', '1709', 18, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (264, 'ROOM-1710', '1710', 18, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (265, 'ROOM-1711', '1711', 18, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (266, 'ROOM-1712', '1712', 18, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Industrial Automation Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (267, 'ROOM-1713', '1713', 18, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Process Control Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (268, 'ROOM-1714', '1714', 18, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Measurement & Transducer Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (269, 'ROOM-1715', '1715', 18, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (270, 'ROOM-1801', '1801', 19, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (271, 'ROOM-1802', '1802', 19, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (272, 'ROOM-1803', '1803', 19, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (273, 'ROOM-1804', '1804', 19, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (274, 'ROOM-1805', '1805', 19, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (275, 'ROOM-1806', '1806', 19, NULL, 'Inside Parent', 1, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (276, 'ROOM-1807', '1807', 19, 275, 'Inside Child', NULL, 'Attached Rest Room to 1806', 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (277, 'ROOM-1809', '1809', 19, NULL, 'Inside Parent', 1, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (278, 'ROOM-1808', '1808', 19, 277, 'Inside Child', NULL, 'Attached Rest Room to 1809', 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (279, 'ROOM-1810', '1810', 19, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (280, 'ROOM-1811-AND-1812', '1811 & 1812', 19, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (281, 'ROOM-1813', '1813', 19, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (282, 'ROOM-1901', '1901', 20, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (283, 'ROOM-1902', '1902', 20, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (284, 'ROOM-1903', '1903', 20, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (285, 'ROOM-1904', '1904', 20, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (286, 'ROOM-1905', '1905', 20, NULL, 'Inside Parent', 1, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (287, 'ROOM-1906', '1906', 20, 286, 'Inside Child', NULL, 'Attached Rest Room to 1905', 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (288, 'ROOM-1907', '1907', 20, NULL, 'Inside Parent', 1, 'HOD Room', 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (289, 'ROOM-1908', '1908', 20, 288, 'Inside Child', NULL, 'Attached Rest Room to 1907', 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (290, 'ROOM-1909', '1909', 20, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (291, 'ROOM-1910', '1910', 20, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (292, 'ROOM-1911', '1911', 20, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (293, 'ROOM-1912', '1912', 20, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (294, 'ROOM-2001', '2001', 21, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (295, 'ROOM-2002', '2002', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (296, 'ROOM-2003', '2003', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (297, 'ROOM-2004', '2004', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (298, 'ROOM-2005', '2005', 21, NULL, 'Inside Parent', 1, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (299, 'ROOM-2006', '2006', 21, 298, 'Inside Child', NULL, 'Attached Rest Room to 2005', 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (300, 'ROOM-2007', '2007', 21, NULL, 'Inside Parent', 1, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (301, 'ROOM-2008', '2008', 21, 300, 'Inside Child', NULL, 'Attached Rest Room to 2007', 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (302, 'ROOM-2009', '2009', 21, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (303, 'ROOM-2010', '2010', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (304, 'ROOM-2011', '2011', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (305, 'ROOM-2012', '2012', 21, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (306, 'ROOM-2051', '2051', 22, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (307, 'ROOM-2052', '2052', 22, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Polytechnic Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (308, 'ROOM-2053', '2053', 22, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Polytechnic Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (309, 'ROOM-2054', '2054', 22, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (310, 'ROOM-2055-AND-2056', '2055 & 2056', 22, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (311, 'ROOM-2057', '2057', 22, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Basic Electric Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (312, 'ROOM-2058', '2058', 22, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (313, 'ROOM-2060', '2060', 22, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Staircase', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (314, 'ROOM-2101', '2101', 18, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (315, 'ROOM-2102', '2102', 18, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Soil Science Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (316, 'ROOM-2103', '2103', 18, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Engineering Geology Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (317, 'ROOM-2104', '2104', 18, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (318, 'ROOM-2105', '2105', 18, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (319, 'ROOM-2106', '2106', 18, NULL, 'Inside Parent', 1, 'Dean SoA Room', 'Office', 0, 'Dean Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (320, 'ROOM-2107', '2107', 18, 319, 'Inside Child', NULL, 'Attached Rest Room to 2106', 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (321, 'ROOM-2108', '2108', 18, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Seminar Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (322, 'ROOM-2109', '2109', 18, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (323, 'ROOM-2201', '2201', 19, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (324, 'ROOM-2202', '2202', 19, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (325, 'ROOM-2203', '2203', 19, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'GIS Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (326, 'ROOM-2204', '2204', 19, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (327, 'ROOM-2205', '2205', 19, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (328, 'ROOM-2206', '2206', 19, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (329, 'ROOM-2207', '2207', 19, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (330, 'ROOM-2208', '2208', 19, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (331, 'ROOM-2209', '2209', 19, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (332, 'ROOM-2301', '2301', 20, NULL, 'Normal', NULL, NULL, 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (333, 'ROOM-2302', '2302', 20, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Horticulture Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (334, 'ROOM-2303', '2303', 20, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (335, 'ROOM-2304', '2304', 20, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (336, 'ROOM-2305', '2305', 20, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (337, 'ROOM-2306', '2306', 20, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Plant Pathology Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (338, 'ROOM-2307', '2307', 20, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Entomology Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (339, 'ROOM-2308', '2308', 20, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (340, 'ROOM-2401', '2401', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (341, 'ROOM-2402', '2402', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (342, 'ROOM-2403', '2403', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (343, 'ROOM-2404', '2404', 21, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (344, 'ROOM-2405', '2405', 21, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (345, 'ROOM-2406', '2406', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (346, 'ROOM-2407', '2407', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (347, 'ROOM-2408', '2408', 21, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (348, 'ROOM-2452', '2452', 22, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (349, 'ROOM-2453', '2453', 22, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (350, 'ROOM-2454', '2454', 22, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Agriculture Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (351, 'ROOM-2455', '2455', 22, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (352, 'ROOM-2456', '2456', 22, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (353, 'ROOM-2457', '2457', 22, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (354, 'ROOM-2458', '2458', 22, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (355, 'ROOM-2501', '2501', 18, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (356, 'ROOM-2502', '2502', 18, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Micro Machine Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (357, 'ROOM-2503', '2503', 18, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Hydraulics Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (358, 'ROOM-2504', '2504', 18, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (359, 'ROOM-2505', '2505', 18, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (360, 'ROOM-2506', '2506', 18, NULL, 'Inside Parent', 1, 'Dean SOE Room', 'Office', 0, 'Dean Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (361, 'ROOM-2507', '2507', 18, 360, 'Inside Child', NULL, 'Attached Rest Room to 2506', 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (362, 'ROOM-2508', '2508', 18, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Seminar Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (363, 'ROOM-2509', '2509', 18, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (364, 'ROOM-2601', '2601', 19, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (365, 'ROOM-2602', '2602', 19, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (366, 'ROOM-2603', '2603', 19, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (367, 'ROOM-2604', '2604', 19, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (368, 'ROOM-2605', '2605', 19, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (369, 'ROOM-2606', '2606', 19, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Computer Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (370, 'ROOM-2607', '2607', 19, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Computer Machine Drawing Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (371, 'ROOM-2608', '2608', 19, NULL, 'Normal', NULL, NULL, 'Office', 0, 'HOD Cabin', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (372, 'ROOM-2701', '2701', 20, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (373, 'ROOM-2702', '2702', 20, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (374, 'ROOM-2703', '2703', 20, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (375, 'ROOM-2704', '2704', 20, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (376, 'ROOM-2705', '2705', 20, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (377, 'ROOM-2706', '2706', 20, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (378, 'ROOM-2707', '2707', 20, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'Computer Engineering Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (379, 'ROOM-2801', '2801', 21, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (380, 'ROOM-2802', '2802', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (381, 'ROOM-2803', '2803', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (382, 'ROOM-2804', '2804', 21, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (383, 'ROOM-2805', '2805', 21, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (384, 'ROOM-2806', '2806', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (385, 'ROOM-2807', '2807', 21, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (386, 'ROOM-2808', '2808', 21, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (387, 'ROOM-2851', '2851', 22, NULL, 'Normal', NULL, NULL, 'Restricted', 0, 'Library', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (388, 'ROOM-2852', '2852', 22, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (389, 'ROOM-2853', '2853', 22, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (390, 'ROOM-2854', '2854', 22, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (391, 'ROOM-2855-AND-2856', '2855 & 2856', 22, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (392, 'ROOM-2857', '2857', 22, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (393, 'ROOM-2858', '2858', 22, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (394, 'ROOM-1401', '1401', 10, NULL, 'Inside Parent', 5, 'Entrance', 'Access', 0, 'Entrance', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (395, 'ROOM-1401A', '1401A', 10, 394, 'Inside Child', NULL, 'Pharmaceutical Chemistry Lab - I', 'Lab Work', 1, 'Lab', 'Pharmaceutical Chemistry Lab - I', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (396, 'ROOM-1401B', '1401B', 10, 394, 'Inside Child', NULL, 'Pharmaceutical Chemistry Lab - II', 'Lab Work', 1, 'Lab', 'Pharmaceutical Chemistry Lab - II', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (397, 'ROOM-1402', '1402', 10, 394, 'Inside Child', NULL, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (398, 'ROOM-1403', '1403', 10, 394, 'Inside Child', NULL, 'Preparation & Balance Room', 'Lab Work', 1, 'Lab', 'Preparation & Balance Room', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (399, 'ROOM-1404', '1404', 10, 394, 'Inside Child', NULL, 'Emergency Exit', 'Access', 0, 'Emergency Exit', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (400, 'ROOM-1405', '1405', 10, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (401, 'ROOM-1406', '1406', 10, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (402, 'ROOM-1407', '1407', 10, NULL, 'Split Parent', 7, 'Parent room 1407', 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (462, 'ROOM-4027', '4027', 23, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (403, 'ROOM-1407-A', '1407-A', 10, 402, 'Split Child', NULL, 'Pharmaceutical Biotechnology Lab', 'Lab Work', 1, 'Lab', 'Pharmaceutical Biotechnology Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (404, 'ROOM-1407-B', '1407-B', 10, 402, 'Split Child', NULL, 'Pharmaceutics Lab (Industrial Pharmacy)', 'Lab Work', 1, 'Lab', 'Pharmaceutics Lab (Industrial Pharmacy)', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (405, 'ROOM-1408', '1408', 10, 402, 'Split Child', NULL, 'Exam Cell', 'Examination', 0, 'Examination Section', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (406, 'ROOM-1409', '1409', 10, 402, 'Split Child', NULL, 'Store Room', 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (407, 'ROOM-1410', '1410', 10, 402, 'Split Child', NULL, 'ASEPTIC Room Lab', 'Lab Work', 1, 'Lab', 'ASEPTIC Room Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (408, 'ROOM-1411', '1411', 10, 402, 'Split Child', NULL, 'DEXA Scan Room Lab', 'Lab Work', 1, 'Lab', 'DEXA Scan Room Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (409, 'ROOM-1412', '1412', 10, 402, 'Split Child', NULL, 'Machine Room Lab', 'Lab Work', 1, 'Lab', 'Machine Room Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (410, 'ROOM-1501', '1501', 11, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (411, 'ROOM-1502', '1502', 11, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (412, 'ROOM-1503-AND-1504', '1503 & 1504', 11, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (413, 'ROOM-1505-AND-1506', '1505 & 1506', 11, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (414, 'ROOM-1507', '1507', 11, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (415, 'ROOM-1508', '1508', 11, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Dean Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (416, 'ROOM-1509', '1509', 11, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (417, 'ROOM-1510', '1510', 11, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (418, 'ROOM-1511', '1511', 11, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (419, 'ROOM-1512', '1512', 11, NULL, 'Split Parent', 5, 'Department of Pharmaceutical Analysis Lab', 'Lab Work', 1, 'Lab', 'Department of Pharmaceutical Analysis Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (420, 'ROOM-1513', '1513', 11, 419, 'Split Child', NULL, 'Pharmaceutics Lab - II', 'Lab Work', 1, 'Lab', 'Pharmaceutics Lab - II', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (421, 'ROOM-1514', '1514', 11, 419, 'Split Child', NULL, 'Pharmaceutical Analysis PG Research Lab', 'Lab Work', 1, 'Research Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (422, 'ROOM-1515', '1515', 11, 419, 'Split Child', NULL, 'Central Instrumentation Lab', 'Lab Work', 1, 'Lab', 'Central Instrumentation Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (423, 'ROOM-1516', '1516', 11, 419, 'Split Child', NULL, 'Pharmaceutical Analysis PG Lab', 'Lab Work', 1, 'Lab', 'Pharmaceutical Analysis PG Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (424, 'ROOM-1517', '1517', 11, 419, 'Split Child', NULL, 'Faculty Room', 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (425, 'ROOM-1601', '1601', 12, NULL, 'Normal', NULL, NULL, 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (426, 'ROOM-1602', '1602', 12, NULL, 'Split Parent', 5, 'Department of Pharmacology', 'Lab Work', 1, 'Lab', 'Department of Pharmacology', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (427, 'ROOM-1603', '1603', 12, 426, 'Split Child', NULL, 'Pharmacognosy Lab - I', 'Lab Work', 1, 'Lab', 'Pharmacognosy Lab - I', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (428, 'ROOM-1604', '1604', 12, 426, 'Split Child', NULL, 'Pharmaceutics PG Research Lab', 'Lab Work', 1, 'Research Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (429, 'ROOM-1605', '1605', 12, 426, 'Split Child', NULL, 'Pharmaceutics PG Research Lab', 'Lab Work', 1, 'Research Lab', NULL, NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (430, 'ROOM-1606', '1606', 12, 426, 'Split Child', NULL, 'Pharmacognosy Lab', 'Lab Work', 1, 'Lab', 'Pharmacognosy Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (431, 'ROOM-1607', '1607', 12, 426, 'Split Child', NULL, 'Store Room', 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (432, 'ROOM-1608', '1608', 12, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (433, 'ROOM-1609', '1609', 12, NULL, 'Split Parent', 3, 'Department of Pharmacy Practice', 'Lab Work', 1, 'Lab', 'Department of Pharmacy Practice', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (434, 'ROOM-1610', '1610', 12, 433, 'Split Child', NULL, 'Pharmaceutics Lab - III', 'Lab Work', 1, 'Lab', 'Pharmaceutics Lab - III', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (435, 'ROOM-1611', '1611', 12, 433, 'Split Child', NULL, 'Pharmacy Practice Lab - I', 'Lab Work', 1, 'Lab', 'Pharmacy Practice Lab - I', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (436, 'ROOM-1612', '1612', 12, 433, 'Split Child', NULL, 'Pharmaceutics PG Lab', 'Lab Work', 1, 'Lab', 'Pharmaceutics PG Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (437, 'ROOM-4000', '4000', 23, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Entrance', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (438, 'ROOM-4001-AND-4002', '4001 & 4002', 23, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Seminar Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (439, 'ROOM-4003-AND-4004', '4003 & 4004', 23, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Seminar Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (440, 'ROOM-4005', '4005', 23, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (441, 'ROOM-4006', '4006', 23, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (442, 'ROOM-4007', '4007', 23, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (443, 'ROOM-4008', '4008', 23, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (444, 'ROOM-4010', '4010', 23, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (445, 'ROOM-4011', '4011', 23, NULL, 'Normal', NULL, NULL, 'Examination', 0, 'Examination Section', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (446, 'ROOM-4012', '4012', 23, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (447, 'ROOM-4013', '4013', 23, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (448, 'ROOM-4014', '4014', 23, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (449, 'ROOM-4015-AND-4016', '4015 & 4016', 23, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Seminar Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (450, 'ROOM-4017-AND-4018', '4017 & 4018', 23, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Seminar Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (451, 'ROOM-4019-AND-4020', '4019 & 4020', 23, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Seminar Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (452, 'ROOM-4021-AND-4022', '4021 & 4022', 23, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Seminar Hall', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (453, 'ROOM-4023', '4023', 23, NULL, 'Split Parent', 5, 'Entrance', 'Access', 0, 'Entrance', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (454, 'ROOM-4023-A', '4023-a', 23, 453, 'Split Child', NULL, 'INVESTIGATORS ROOM', 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (455, 'ROOM-4023-B', '4023-b', 23, 453, 'Split Child', NULL, 'PROJECT EXECUTION..OFFICE', 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (456, 'ROOM-4023-C', '4023-c', 23, 453, 'Split Child', NULL, 'CONFERENCE HALL', 'Meeting', 1, 'Conference Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (457, 'ROOM-4023-D', '4023-d', 23, 453, 'Split Child', NULL, 'Training and E-Marketing Room', 'Multipurpose', 1, 'Multipurpose Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (458, 'ROOM-4023-E', '4023-e', 23, 453, 'Split Child', NULL, 'IDEA LAB', 'Lab Work', 1, 'Lab', 'IDEA LAB', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (459, 'ROOM-4024', '4024', 23, NULL, 'Normal', NULL, NULL, 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (460, 'ROOM-4025', '4025', 23, NULL, 'Normal', NULL, NULL, 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (461, 'ROOM-4026', '4026', 23, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (463, 'ROOM-4028', '4028', 23, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (464, 'ROOM-4029', '4029', 23, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (465, 'ROOM-4030', '4030', 23, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (466, 'ROOM-4100', '4100', 24, NULL, 'Normal', NULL, NULL, 'Healthcare', 0, 'Medical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (467, 'ROOM-4101', '4101', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (468, 'ROOM-4102', '4102', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (469, 'ROOM-4103', '4103', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (470, 'ROOM-4104', '4104', 24, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (471, 'ROOM-4105', '4105', 24, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (472, 'ROOM-4106', '4106', 24, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (473, 'ROOM-4107', '4107', 24, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (474, 'ROOM-4108', '4108', 24, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (475, 'ROOM-4009-AND-4110', '4009 & 4110', 24, NULL, 'Shared Room', NULL, NULL, 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (476, 'ROOM-4111', '4111', 24, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (477, 'ROOM-4112', '4112', 24, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (478, 'ROOM-4113', '4113', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (479, 'ROOM-4114', '4114', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (480, 'ROOM-4115', '4115', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (481, 'ROOM-4116', '4116', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (482, 'ROOM-4117', '4117', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (483, 'ROOM-4118', '4118', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (484, 'ROOM-4119', '4119', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (485, 'ROOM-4120', '4120', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (486, 'ROOM-4121', '4121', 24, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Dean Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (487, 'ROOM-4122', '4122', 24, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Entrance', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (488, 'ROOM-4123', '4123', 24, NULL, 'Normal', NULL, NULL, 'Access', 0, 'Entrance', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (489, 'ROOM-4124', '4124', 24, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (490, 'ROOM-4125', '4125', 24, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (491, 'ROOM-4126', '4126', 24, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (492, 'ROOM-4127', '4127', 24, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (493, 'ROOM-4128', '4128', 24, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (494, 'ROOM-4129', '4129', 24, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (495, 'ROOM-4130', '4130', 24, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (496, 'ROOM-4200', '4200', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (497, 'ROOM-4201', '4201', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (498, 'ROOM-4202', '4202', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (499, 'ROOM-4203', '4203', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (500, 'ROOM-4204', '4204', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (501, 'ROOM-4205', '4205', 25, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (502, 'ROOM-4206', '4206', 25, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (503, 'ROOM-4207', '4207', 25, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (504, 'ROOM-4208', '4208', 25, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (505, 'ROOM-4210', '4210', 25, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (506, 'ROOM-4211', '4211', 25, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (507, 'ROOM-4212', '4212', 25, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (508, 'ROOM-4213', '4213', 25, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (509, 'ROOM-4214', '4214', 25, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (510, 'ROOM-4215', '4215', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (511, 'ROOM-4216', '4216', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (512, 'ROOM-4217', '4217', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (513, 'ROOM-4218', '4218', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (514, 'ROOM-4219', '4219', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (515, 'ROOM-4220', '4220', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (516, 'ROOM-4221', '4221', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (517, 'ROOM-4222', '4222', 25, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (518, 'ROOM-4223', '4223', 25, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (519, 'ROOM-4224', '4224', 25, NULL, 'Normal', NULL, NULL, 'Storage', 0, 'Store', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (520, 'ROOM-4300', '4300', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (521, 'ROOM-4301', '4301', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (522, 'ROOM-4302', '4302', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (523, 'ROOM-4303', '4303', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (524, 'ROOM-4304', '4304', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (525, 'ROOM-4305', '4305', 26, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (526, 'ROOM-4306', '4306', 26, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (527, 'ROOM-4307', '4307', 26, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (528, 'ROOM-4308', '4308', 26, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (529, 'ROOM-4310', '4310', 26, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (530, 'ROOM-4311', '4311', 26, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Office', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (531, 'ROOM-4312', '4312', 26, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (532, 'ROOM-4313', '4313', 26, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (533, 'ROOM-4314', '4314', 26, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (534, 'ROOM-4315', '4315', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (535, 'ROOM-4316', '4316', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (536, 'ROOM-4317', '4317', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (537, 'ROOM-4318', '4318', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (538, 'ROOM-4319', '4319', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (539, 'ROOM-4320', '4320', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (540, 'ROOM-4321', '4321', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (541, 'ROOM-4322-AND-4323', '4322 & 4323', 26, NULL, 'Shared Room', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (542, 'ROOM-4324', '4324', 26, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (543, 'ROOM-4325', '4325', 26, NULL, 'Normal', NULL, NULL, 'Lab Work', 1, 'Lab', 'DBCS Forensic Lab', NULL, 30, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (544, 'ROOM-4400', '4400', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (545, 'ROOM-4401', '4401', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (546, 'ROOM-4402', '4402', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (547, 'ROOM-4403', '4403', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (548, 'ROOM-4404', '4404', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (549, 'ROOM-4405', '4405', 27, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (550, 'ROOM-4406', '4406', 27, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Female', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (551, 'ROOM-4407', '4407', 27, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (552, 'ROOM-4408', '4408', 27, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (553, 'ROOM-4410', '4410', 27, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Server Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (554, 'ROOM-4411', '4411', 27, NULL, 'Normal', NULL, NULL, 'Restricted', 0, 'Common Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (555, 'ROOM-4412', '4412', 27, NULL, 'Normal', NULL, NULL, 'Utility', 0, 'Electrical Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (556, 'ROOM-4413', '4413', 27, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (557, 'ROOM-4414', '4414', 27, NULL, 'Normal', NULL, NULL, 'Restroom', 0, 'Restroom', NULL, 'Male', 0, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (558, 'ROOM-4415', '4415', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (559, 'ROOM-4416', '4416', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (560, 'ROOM-4417', '4417', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (561, 'ROOM-4418', '4418', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (562, 'ROOM-4419', '4419', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (563, 'ROOM-4420', '4420', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (564, 'ROOM-4421', '4421', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (565, 'ROOM-4422', '4422', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (566, 'ROOM-4423', '4423', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (567, 'ROOM-4424', '4424', 27, NULL, 'Normal', NULL, NULL, 'Teaching', 1, 'Classroom', NULL, NULL, 70, NULL, 'Available', NULL, NULL);
INSERT INTO public.rooms VALUES (568, 'ROOM-4425', '4425', 27, NULL, 'Normal', NULL, NULL, 'Office', 0, 'Faculty Room', NULL, NULL, 0, NULL, 'Available', NULL, NULL);


--
-- Data for Name: schedules; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.schedules VALUES (48, 'SCHD-COMPUTER-4-0231', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 190, 'Monday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (49, 'SCHD-COMPUTER-4-0232', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 190, 'Monday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (50, 'SCHD-COMPUTER-4-0242', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 233, 'Tuesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (51, 'SCHD-COMPUTER-4-0243', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 233, 'Tuesday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (52, 'SCHD-COMPUTER-4-0244', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Wednesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (53, 'SCHD-COMPUTER-4-0245', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Wednesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (54, 'SCHD-COMPUTER-4-0256', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Thursday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (55, 'SCHD-COMPUTER-4-0257', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Thursday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (56, 'SCHD-COMPUTER-4-0263', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 218, 'Friday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (57, 'SCHD-COMPUTER-4-0264', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 218, 'Friday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (58, 'SCHD-COMPUTER-4-0265', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 234, 'Monday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (59, 'SCHD-COMPUTER-4-0266', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 234, 'Monday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (60, 'SCHD-COMPUTER-4-0267', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Monday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (61, 'SCHD-COMPUTER-4-0268', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Monday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (62, 'SCHD-COMPUTER-4-0279', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Wednesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (63, 'SCHD-COMPUTER-4-0280', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Wednesday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (64, 'SCHD-COMPUTER-4-0289', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 190, 'Friday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (65, 'SCHD-COMPUTER-4-0290', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 190, 'Friday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (66, 'SCHD-COMPUTER-4-0291', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 234, 'Friday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (67, 'SCHD-COMPUTER-4-0292', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 234, 'Friday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (68, 'SCHD-COMPUTER-4-0298', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 226, 'Monday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (69, 'SCHD-COMPUTER-4-0299', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 226, 'Monday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (70, 'SCHD-COMPUTER-4-0304', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Tuesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (71, 'SCHD-COMPUTER-4-0305', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Tuesday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (72, 'SCHD-COMPUTER-4-0312', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Thursday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (73, 'SCHD-COMPUTER-4-0313', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Thursday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (74, 'SCHD-COMPUTER-4-0317', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 223, 'Friday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (75, 'SCHD-COMPUTER-4-0318', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 223, 'Friday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (76, 'SCHD-COMPUTER-4-0319', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Friday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (77, 'SCHD-COMPUTER-4-0320', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Friday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (78, 'SCHD-COMPUTER-4-0321', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 121, 'Friday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (79, 'SCHD-COMPUTER-4-0330', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Tuesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (80, 'SCHD-COMPUTER-4-0331', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Tuesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (81, 'SCHD-COMPUTER-4-0336', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 245, 'Wednesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (82, 'SCHD-COMPUTER-4-0337', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 245, 'Wednesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (83, 'SCHD-COMPUTER-4-0341', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Wednesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (84, 'SCHD-COMPUTER-4-0342', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Wednesday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (85, 'SCHD-COMPUTER-4-0348', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 226, 'Thursday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (86, 'SCHD-COMPUTER-4-0349', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 226, 'Thursday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (87, 'SCHD-COMPUTER-4-0355', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 190, 'Friday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (88, 'SCHD-COMPUTER-4-0356', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 190, 'Friday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (89, 'SCHD-COMPUTER-4-0360', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 245, 'Monday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (90, 'SCHD-COMPUTER-4-0361', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 245, 'Monday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (91, 'SCHD-COMPUTER-4-0364', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Tuesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (92, 'SCHD-COMPUTER-4-0365', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Tuesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (93, 'SCHD-COMPUTER-4-0374', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 110, 'Wednesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (94, 'SCHD-COMPUTER-4-0375', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 110, 'Wednesday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (95, 'SCHD-COMPUTER-4-0376', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Wednesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (96, 'SCHD-COMPUTER-4-0377', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Wednesday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (97, 'SCHD-COMPUTER-4-0389', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Friday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (98, 'SCHD-COMPUTER-4-0390', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Friday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (99, 'SCHD-COMPUTER-4-0396', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Monday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (100, 'SCHD-COMPUTER-4-0397', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Monday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (101, 'SCHD-COMPUTER-4-0398', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 214, 'Tuesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (102, 'SCHD-COMPUTER-4-0399', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 214, 'Tuesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (103, 'SCHD-COMPUTER-4-0401', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Ms. CH. Bhavitha', 39, 'Tuesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (104, 'SCHD-COMPUTER-4-0402', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Ms. CH. Bhavitha', 39, 'Tuesday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (105, 'SCHD-COMPUTER-4-0403', 46, '22IT101001', 'Software Engineering', 'Mr. E. Vimal Raj', 125, 'Tuesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (106, 'SCHD-COMPUTER-4-0408', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Wednesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (107, 'SCHD-COMPUTER-4-0409', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Wednesday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (108, 'SCHD-COMPUTER-4-0410', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 130, 'Wednesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (109, 'SCHD-COMPUTER-4-0412', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 223, 'Thursday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (110, 'SCHD-COMPUTER-4-0413', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 223, 'Thursday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (111, 'SCHD-COMPUTER-4-0415', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 39, 'Thursday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (112, 'SCHD-COMPUTER-4-0416', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 39, 'Thursday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (113, 'SCHD-COMPUTER-4-0417', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 121, 'Thursday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (114, 'SCHD-COMPUTER-4-0422', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Friday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (115, 'SCHD-COMPUTER-4-0423', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Friday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (116, 'SCHD-COMPUTER-4-0425', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 226, 'Monday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (117, 'SCHD-COMPUTER-4-0426', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 226, 'Monday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (118, 'SCHD-COMPUTER-4-0427', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Monday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (119, 'SCHD-COMPUTER-4-0428', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Monday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (120, 'SCHD-COMPUTER-4-0433', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Ms. CH. Bhavitha', 349, 'Tuesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (121, 'SCHD-COMPUTER-4-0437', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Wednesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (122, 'SCHD-COMPUTER-4-0438', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Wednesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (123, 'SCHD-COMPUTER-4-0439', 46, '22IT101001', 'Software Engineering', 'Mr. E. Vimal Raj', 559, 'Wednesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (124, 'SCHD-COMPUTER-4-0440', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 559, 'Wednesday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (125, 'SCHD-COMPUTER-4-0441', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 226, 'Wednesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (126, 'SCHD-COMPUTER-4-0442', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 226, 'Wednesday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (127, 'SCHD-COMPUTER-4-0445', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 349, 'Thursday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (128, 'SCHD-COMPUTER-4-0446', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 349, 'Thursday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (129, 'SCHD-COMPUTER-4-0447', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Thursday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (130, 'SCHD-COMPUTER-4-0448', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Thursday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (131, 'SCHD-COMPUTER-4-0454', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Monday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (132, 'SCHD-COMPUTER-4-0455', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Monday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (133, 'SCHD-COMPUTER-4-0456', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 214, 'Monday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (134, 'SCHD-COMPUTER-4-0457', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 214, 'Monday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (135, 'SCHD-COMPUTER-4-0464', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Tuesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (136, 'SCHD-COMPUTER-4-0465', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Tuesday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (137, 'SCHD-COMPUTER-4-0467', 46, '22IT101001', 'Software Engineering', 'Mr. E. Vimal Raj', 130, 'Wednesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (138, 'SCHD-COMPUTER-4-0472', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 233, 'Thursday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (139, 'SCHD-COMPUTER-4-0473', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 233, 'Thursday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (140, 'SCHD-COMPUTER-4-0478', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Friday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (141, 'SCHD-COMPUTER-4-0479', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 191, 'Friday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (142, 'SCHD-COMPUTER-4-0483', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Monday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (143, 'SCHD-COMPUTER-4-0484', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Monday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (144, 'SCHD-COMPUTER-4-0488', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Ms. CH. Bhavitha', 374, 'Monday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (145, 'SCHD-COMPUTER-4-0493', 46, '22IT101001', 'Software Engineering', 'Mr. E. Vimal Raj', 40, 'Tuesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (146, 'SCHD-COMPUTER-4-0494', 46, '22IT101001', 'Software Engineering', 'Mr. E. Vimal Raj', 40, 'Tuesday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (147, 'SCHD-COMPUTER-4-0495', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 214, 'Tuesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (148, 'SCHD-COMPUTER-4-0496', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 214, 'Tuesday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (149, 'SCHD-COMPUTER-4-0497', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Wednesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (150, 'SCHD-COMPUTER-4-0498', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Wednesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (162, 'SCHD-COMPUTER-4-0520', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Monday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (151, 'SCHD-COMPUTER-4-0500', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 542, 'Wednesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (152, 'SCHD-COMPUTER-4-0501', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 542, 'Wednesday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (163, 'SCHD-COMPUTER-4-0521', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 346, 'Monday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (153, 'SCHD-COMPUTER-4-0506', 46, '22IT101001', 'Software Engineering', 'Mr. E. Vimal Raj', 40, 'Thursday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (154, 'SCHD-COMPUTER-4-0507', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Ms. CH. Bhavitha', 40, 'Thursday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (155, 'SCHD-COMPUTER-4-0508', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Thursday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (156, 'SCHD-COMPUTER-4-0509', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Thursday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (164, 'SCHD-COMPUTER-4-0523', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 218, 'Tuesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (157, 'SCHD-COMPUTER-4-0513', 46, '22IT101001', 'Software Engineering', 'Mr. E. Vimal Raj', 46, 'Friday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (158, 'SCHD-COMPUTER-4-0514', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 46, 'Friday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (159, 'SCHD-COMPUTER-4-0515', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 219, 'Friday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (160, 'SCHD-COMPUTER-4-0516', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 219, 'Friday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (161, 'SCHD-COMPUTER-4-0519', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 196, 'Monday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (165, 'SCHD-COMPUTER-4-0524', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 218, 'Tuesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (166, 'SCHD-COMPUTER-4-0525', 46, '22IT101001', 'Software Engineering', 'Mr. E. Vimal Raj', 42, 'Tuesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (167, 'SCHD-COMPUTER-4-0526', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Ms. CH. Bhavitha', 42, 'Tuesday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (168, 'SCHD-COMPUTER-4-0531', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 203, 'Wednesday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (169, 'SCHD-COMPUTER-4-0532', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 203, 'Wednesday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (170, 'SCHD-COMPUTER-4-0537', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 42, 'Thursday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (171, 'SCHD-COMPUTER-4-0538', 46, '22CB102002', 'Computer Networks', 'Dr. P. Prathusha', 42, 'Thursday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (172, 'SCHD-COMPUTER-4-0539', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 245, 'Thursday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (173, 'SCHD-COMPUTER-4-0540', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT2', 245, 'Thursday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (174, 'SCHD-COMPUTER-4-0541', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Friday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (175, 'SCHD-COMPUTER-4-0542', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT3', 195, 'Friday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (176, 'SCHD-COMPUTER-4-0543', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Ms. CH. Bhavitha', 126, 'Friday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (177, 'SCHD-COMPUTER-4-0544', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Ms. CH. Bhavitha', 126, 'Friday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (178, 'SCHD-COMPUTER-6-0547', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Monday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (179, 'SCHD-COMPUTER-6-0548', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Monday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (180, 'SCHD-COMPUTER-6-0555', 46, '', 'GL', '', 166, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (181, 'SCHD-COMPUTER-6-0556', 46, '', 'GL', '', 166, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (182, 'SCHD-COMPUTER-6-0561', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Wednesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (183, 'SCHD-COMPUTER-6-0562', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Wednesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (184, 'SCHD-COMPUTER-6-0567', 46, '', 'GL', '', 166, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (185, 'SCHD-COMPUTER-6-0568', 46, '', 'GL', '', 166, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (186, 'SCHD-COMPUTER-6-0579', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Monday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (187, 'SCHD-COMPUTER-6-0580', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Monday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (188, 'SCHD-COMPUTER-6-0585', 46, '', 'GL', '', 167, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (189, 'SCHD-COMPUTER-6-0586', 46, '', 'GL', '', 167, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (190, 'SCHD-COMPUTER-6-0589', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 46, 'Wednesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (191, 'SCHD-COMPUTER-6-0590', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 46, 'Wednesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (192, 'SCHD-COMPUTER-6-0593', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Wednesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (193, 'SCHD-COMPUTER-6-0594', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Wednesday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (194, 'SCHD-COMPUTER-6-0595', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 126, 'Thursday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (195, 'SCHD-COMPUTER-6-0596', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 126, 'Thursday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (196, 'SCHD-COMPUTER-6-0597', 46, '', 'GL', '', 167, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (197, 'SCHD-COMPUTER-6-0598', 46, '', 'GL', '', 167, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (198, 'SCHD-COMPUTER-6-0607', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 125, 'Monday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (199, 'SCHD-COMPUTER-6-0608', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 125, 'Monday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (200, 'SCHD-COMPUTER-6-0611', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Monday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (201, 'SCHD-COMPUTER-6-0612', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Monday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (202, 'SCHD-COMPUTER-6-0615', 46, '', 'GL', '', 178, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (203, 'SCHD-COMPUTER-6-0616', 46, '', 'GL', '', 178, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (204, 'SCHD-COMPUTER-6-0617', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 129, 'Tuesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (205, 'SCHD-COMPUTER-6-0619', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 351, 'Wednesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (206, 'SCHD-COMPUTER-6-0620', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 351, 'Wednesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (207, 'SCHD-COMPUTER-6-0625', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Thursday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (208, 'SCHD-COMPUTER-6-0626', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Thursday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (209, 'SCHD-COMPUTER-6-0627', 46, '', 'GL', '', 178, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (210, 'SCHD-COMPUTER-6-0628', 46, '', 'GL', '', 178, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (211, 'SCHD-COMPUTER-6-0635', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 374, 'Friday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (212, 'SCHD-COMPUTER-6-0643', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Tuesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (213, 'SCHD-COMPUTER-6-0644', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Tuesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (214, 'SCHD-COMPUTER-6-0645', 46, '', 'GL', '', 188, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (215, 'SCHD-COMPUTER-6-0646', 46, '', 'GL', '', 188, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (216, 'SCHD-COMPUTER-6-0657', 46, '', 'GL', '', 188, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (217, 'SCHD-COMPUTER-6-0658', 46, '', 'GL', '', 188, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (218, 'SCHD-COMPUTER-6-0659', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Thursday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (219, 'SCHD-COMPUTER-6-0660', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Thursday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (220, 'SCHD-COMPUTER-6-0677', 46, '', 'GL', '', 189, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (221, 'SCHD-COMPUTER-6-0678', 46, '', 'GL', '', 189, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (222, 'SCHD-COMPUTER-6-0679', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Tuesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (223, 'SCHD-COMPUTER-6-0680', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Tuesday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (224, 'SCHD-COMPUTER-6-0686', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 352, 'Wednesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (225, 'SCHD-COMPUTER-6-0691', 46, '', 'GL', '', 189, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (226, 'SCHD-COMPUTER-6-0692', 46, '', 'GL', '', 189, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (227, 'SCHD-COMPUTER-6-0698', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 334, 'Friday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (228, 'SCHD-COMPUTER-6-0699', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 334, 'Friday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (229, 'SCHD-COMPUTER-6-0700', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Friday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (230, 'SCHD-COMPUTER-6-0701', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Friday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (231, 'SCHD-COMPUTER-6-0710', 46, '', 'GL', '', 190, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (232, 'SCHD-COMPUTER-6-0711', 46, '', 'GL', '', 190, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (233, 'SCHD-COMPUTER-6-0714', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Wednesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (234, 'SCHD-COMPUTER-6-0715', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Wednesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (235, 'SCHD-COMPUTER-6-0722', 46, '', 'GL', '', 190, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (236, 'SCHD-COMPUTER-6-0723', 46, '', 'GL', '', 190, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (237, 'SCHD-COMPUTER-6-0728', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Friday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (238, 'SCHD-COMPUTER-6-0729', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 166, 'Friday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (239, 'SCHD-COMPUTER-6-0734', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 130, 'Monday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (240, 'SCHD-COMPUTER-6-0735', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 130, 'Monday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (241, 'SCHD-COMPUTER-6-0740', 46, '', 'GL', '', 191, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (242, 'SCHD-COMPUTER-6-0741', 46, '', 'GL', '', 191, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (243, 'SCHD-COMPUTER-6-0746', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Wednesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (244, 'SCHD-COMPUTER-6-0747', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Wednesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (245, 'SCHD-COMPUTER-6-0752', 46, '', 'GL', '', 191, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (246, 'SCHD-COMPUTER-6-0753', 46, '', 'GL', '', 191, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (247, 'SCHD-COMPUTER-6-0756', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 129, 'Friday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (248, 'SCHD-COMPUTER-6-0757', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 129, 'Friday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (249, 'SCHD-COMPUTER-6-0758', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 296, 'Friday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (250, 'SCHD-COMPUTER-6-0759', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 296, 'Friday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (251, 'SCHD-COMPUTER-6-0760', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 58, 'Friday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (252, 'SCHD-COMPUTER-6-0761', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 58, 'Friday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (253, 'SCHD-COMPUTER-6-0770', 46, '', 'GL', '', 195, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (254, 'SCHD-COMPUTER-6-0771', 46, '', 'GL', '', 195, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (255, 'SCHD-COMPUTER-6-0774', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Wednesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (256, 'SCHD-COMPUTER-6-0775', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Wednesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (257, 'SCHD-COMPUTER-6-0782', 46, '', 'GL', '', 195, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (258, 'SCHD-COMPUTER-6-0783', 46, '', 'GL', '', 195, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (259, 'SCHD-COMPUTER-6-0788', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Friday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (260, 'SCHD-COMPUTER-6-0789', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Friday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (261, 'SCHD-COMPUTER-6-0792', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 562, 'Monday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (262, 'SCHD-COMPUTER-6-0793', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 562, 'Monday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (263, 'SCHD-COMPUTER-6-0794', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 39, 'Monday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (264, 'SCHD-COMPUTER-6-0795', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 39, 'Monday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (265, 'SCHD-COMPUTER-6-0796', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 352, 'Monday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (266, 'SCHD-COMPUTER-6-0798', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 42, 'Tuesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (267, 'SCHD-COMPUTER-6-0799', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 42, 'Tuesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (268, 'SCHD-COMPUTER-6-0800', 46, '', 'GL', '', 196, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (269, 'SCHD-COMPUTER-6-0801', 46, '', 'GL', '', 196, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (270, 'SCHD-COMPUTER-6-0802', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Tuesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (271, 'SCHD-COMPUTER-6-0803', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Tuesday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (272, 'SCHD-COMPUTER-6-0804', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 39, 'Wednesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (273, 'SCHD-COMPUTER-6-0805', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 39, 'Wednesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (274, 'SCHD-COMPUTER-6-0806', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 349, 'Wednesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (275, 'SCHD-COMPUTER-6-0807', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 349, 'Wednesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (276, 'SCHD-COMPUTER-6-0808', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 39, 'Wednesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (277, 'SCHD-COMPUTER-6-0810', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 39, 'Thursday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (278, 'SCHD-COMPUTER-6-0811', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 39, 'Thursday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (279, 'SCHD-COMPUTER-6-0812', 46, '', 'GL', '', 196, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (280, 'SCHD-COMPUTER-6-0813', 46, '', 'GL', '', 196, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (281, 'SCHD-COMPUTER-6-0814', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 129, 'Thursday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (282, 'SCHD-COMPUTER-6-0816', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Friday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (283, 'SCHD-COMPUTER-6-0817', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Friday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (284, 'SCHD-COMPUTER-6-0818', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 88, 'Friday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (285, 'SCHD-COMPUTER-6-0819', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 88, 'Friday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (286, 'SCHD-COMPUTER-6-0820', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 91, 'Friday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (287, 'SCHD-COMPUTER-6-0822', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 44, 'Monday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (288, 'SCHD-COMPUTER-6-0823', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 44, 'Monday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (289, 'SCHD-COMPUTER-6-0824', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 349, 'Monday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (290, 'SCHD-COMPUTER-6-0825', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 349, 'Monday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (291, 'SCHD-COMPUTER-6-0826', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 100, 'Monday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (292, 'SCHD-COMPUTER-6-0828', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Tuesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (293, 'SCHD-COMPUTER-6-0829', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Tuesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (294, 'SCHD-COMPUTER-6-0830', 46, '', 'GL', '', 203, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (295, 'SCHD-COMPUTER-6-0831', 46, '', 'GL', '', 203, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (296, 'SCHD-COMPUTER-6-0832', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 44, 'Tuesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (297, 'SCHD-COMPUTER-6-0834', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 88, 'Wednesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (298, 'SCHD-COMPUTER-6-0835', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 88, 'Wednesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (299, 'SCHD-COMPUTER-6-0836', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 97, 'Wednesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (300, 'SCHD-COMPUTER-6-0837', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 97, 'Wednesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (301, 'SCHD-COMPUTER-6-0838', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 44, 'Wednesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (302, 'SCHD-COMPUTER-6-0840', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 128, 'Thursday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (303, 'SCHD-COMPUTER-6-0841', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 128, 'Thursday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (304, 'SCHD-COMPUTER-6-0842', 46, '', 'GL', '', 203, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (305, 'SCHD-COMPUTER-6-0843', 46, '', 'GL', '', 203, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (306, 'SCHD-COMPUTER-6-0844', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Thursday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (307, 'SCHD-COMPUTER-6-0845', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Thursday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (308, 'SCHD-COMPUTER-6-0846', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 99, 'Friday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (309, 'SCHD-COMPUTER-6-0847', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 99, 'Friday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (310, 'SCHD-COMPUTER-6-0848', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 44, 'Friday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (311, 'SCHD-COMPUTER-6-0849', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 44, 'Friday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (312, 'SCHD-COMPUTER-6-0850', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 130, 'Friday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (313, 'SCHD-COMPUTER-6-0852', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 129, 'Monday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (314, 'SCHD-COMPUTER-6-0853', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 129, 'Monday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (315, 'SCHD-COMPUTER-6-0854', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 47, 'Monday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (316, 'SCHD-COMPUTER-6-0855', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 47, 'Monday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (317, 'SCHD-COMPUTER-6-0856', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Monday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (318, 'SCHD-COMPUTER-6-0857', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Monday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (319, 'SCHD-COMPUTER-6-0858', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 129, 'Tuesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (320, 'SCHD-COMPUTER-6-0859', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 129, 'Tuesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (321, 'SCHD-COMPUTER-6-0860', 46, '', 'GL', '', 211, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (322, 'SCHD-COMPUTER-6-0861', 46, '', 'GL', '', 211, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (323, 'SCHD-COMPUTER-6-0862', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 100, 'Tuesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (324, 'SCHD-COMPUTER-6-0864', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 129, 'Wednesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (325, 'SCHD-COMPUTER-6-0865', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 129, 'Wednesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (326, 'SCHD-COMPUTER-6-0866', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 47, 'Wednesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (327, 'SCHD-COMPUTER-6-0867', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 47, 'Wednesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (328, 'SCHD-COMPUTER-6-0868', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 91, 'Wednesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (329, 'SCHD-COMPUTER-6-0870', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Thursday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (330, 'SCHD-COMPUTER-6-0871', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Thursday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (331, 'SCHD-COMPUTER-6-0872', 46, '', 'GL', '', 211, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (332, 'SCHD-COMPUTER-6-0873', 46, '', 'GL', '', 211, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (333, 'SCHD-COMPUTER-6-0874', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 91, 'Thursday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (334, 'SCHD-COMPUTER-6-0876', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 47, 'Friday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (335, 'SCHD-COMPUTER-6-0877', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 47, 'Friday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (336, 'SCHD-COMPUTER-6-0878', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 47, 'Friday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (337, 'SCHD-COMPUTER-6-0879', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 47, 'Friday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (338, 'SCHD-COMPUTER-6-0880', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 47, 'Friday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (339, 'SCHD-COMPUTER-6-0882', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 40, 'Monday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (340, 'SCHD-COMPUTER-6-0883', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 40, 'Monday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (341, 'SCHD-COMPUTER-6-0884', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Monday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (342, 'SCHD-COMPUTER-6-0885', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Monday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (343, 'SCHD-COMPUTER-6-0886', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 40, 'Monday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (344, 'SCHD-COMPUTER-6-0888', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 130, 'Tuesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (345, 'SCHD-COMPUTER-6-0889', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 130, 'Tuesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (346, 'SCHD-COMPUTER-6-0890', 46, '', 'GL', '', 212, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (347, 'SCHD-COMPUTER-6-0891', 46, '', 'GL', '', 212, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (348, 'SCHD-COMPUTER-6-0892', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 40, 'Tuesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (349, 'SCHD-COMPUTER-6-0894', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 40, 'Wednesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (350, 'SCHD-COMPUTER-6-0895', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 40, 'Wednesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (351, 'SCHD-COMPUTER-6-0896', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 126, 'Wednesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (352, 'SCHD-COMPUTER-6-0897', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 126, 'Wednesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (353, 'SCHD-COMPUTER-6-0898', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Wednesday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (354, 'SCHD-COMPUTER-6-0899', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Wednesday', '15:45', '16:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (355, 'SCHD-COMPUTER-6-0900', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 40, 'Thursday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (356, 'SCHD-COMPUTER-6-0901', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 40, 'Thursday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (357, 'SCHD-COMPUTER-6-0902', 46, '', 'GL', '', 212, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (358, 'SCHD-COMPUTER-6-0903', 46, '', 'GL', '', 212, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (359, 'SCHD-COMPUTER-6-0904', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 42, 'Thursday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (360, 'SCHD-COMPUTER-6-0906', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 346, 'Friday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (361, 'SCHD-COMPUTER-6-0907', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 346, 'Friday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (362, 'SCHD-COMPUTER-6-0908', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 559, 'Friday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (363, 'SCHD-COMPUTER-6-0909', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 559, 'Friday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (364, 'SCHD-COMPUTER-6-0910', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 40, 'Friday', '14:45', '15:45', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (365, 'SCHD-COMPUTER-6-0912', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Monday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (366, 'SCHD-COMPUTER-6-0913', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 167, 'Monday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (367, 'SCHD-COMPUTER-6-0918', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 125, 'Tuesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (368, 'SCHD-COMPUTER-6-0919', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 125, 'Tuesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (369, 'SCHD-COMPUTER-6-0920', 46, '', 'GL', '', 213, 'Tuesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (370, 'SCHD-COMPUTER-6-0921', 46, '', 'GL', '', 213, 'Tuesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (371, 'SCHD-COMPUTER-6-0924', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 188, 'Wednesday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (372, 'SCHD-COMPUTER-6-0925', 46, '22LG101703S', 'Logical Reasoning and Recruitment Essentials', 'Industry Trainer-LT3', 188, 'Wednesday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (373, 'SCHD-COMPUTER-6-0926', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 130, 'Wednesday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (374, 'SCHD-COMPUTER-6-0927', 46, '22AI102005', 'Artificial Neural Networks', 'Mr. S. Periasamy', 130, 'Wednesday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (375, 'SCHD-COMPUTER-6-0930', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 121, 'Thursday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (376, 'SCHD-COMPUTER-6-0931', 46, '22CS102006', 'Compiler Design', 'Mr. E. Vimal Raj', 121, 'Thursday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (377, 'SCHD-COMPUTER-6-0932', 46, '', 'GL', '', 213, 'Thursday', '11:30', '12:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (378, 'SCHD-COMPUTER-6-0933', 46, '', 'GL', '', 213, 'Thursday', '12:30', '13:30', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (379, 'SCHD-COMPUTER-6-0936', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 125, 'Friday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (380, 'SCHD-COMPUTER-6-0937', 46, '22IT102003', 'Cloud Computing', 'Ms. P. Bhargavi', 125, 'Friday', '10:00', '11:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (381, 'SCHD-COMPUTER-6-0942', 46, '22CB101001', 'Cyber Security Essentials', 'Mr. Shaik Salam', 126, 'Monday', '09:00', '10:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (382, 'SCH-1I9GC7F', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT1', 234, 'Monday', '09:00', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (383, 'SCH-VM4K8SB', 46, '22CS102035S', 'Competitive Programming Lab', 'Industry Trainer-CT1', 191, 'Monday', '11:10', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (384, 'SCH-8CSXV4G', 46, '22CB102002', 'Computer Networks', 'Dr. T.V.V. Sathya Narayana', 126, 'Monday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (385, 'SCH-OB3IOWI', 46, '22MM101407M', 'Number Theory and Algebra', 'MOOC', 126, 'Monday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (386, 'SCH-0HAPSQY', 46, '22MM101407M', 'Number Theory and Algebra', 'MOOC', 126, 'Tuesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (387, 'SCH-9GQXI0L', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Dr. V. K. Somasekhar Srinivas', 126, 'Tuesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (388, 'SCH-WTQA4V8', 46, '22CB102002', 'Computer Networks Lab', 'Dr. T.V.V. Sathya Narayana', 126, 'Tuesday', '11:10', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (389, 'SCH-UXSA8T2', 46, '22CB102002', 'Computer Networks', 'Dr. T.V.V. Sathya Narayana', 126, 'Tuesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (390, 'SCH-K73PYLP', 46, '22CE107601M', 'Environmental Science', 'MOOC', 126, 'Tuesday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (391, 'SCH-GXX7RFW', 46, '22ME101703M', 'Management Science', 'MOOC', 126, 'Wednesday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (392, 'SCH-3BUQK02', 46, '22ME101703M', 'Management Science', 'MOOC', 126, 'Wednesday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (393, 'SCH-0NZRXYB', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT1', 195, 'Wednesday', '11:10', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (394, 'SCH-BBE77S1', 46, '22IT101001', 'Software Engineering', 'Ms. N. Nalini', 126, 'Wednesday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (395, 'SCH-HYKKJNS', 46, '22MM101407M', 'Number Theory and Algebra', 'MOOC', 126, 'Wednesday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (396, 'SCH-20GB4RK', 46, '22CE107601M', 'Environmental Science', 'MOOC', 126, 'Thursday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (397, 'SCH-AL2O9UR', 46, '22ME101703M', 'Management Science', 'MOOC', 126, 'Thursday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (398, 'SCH-7G5QP0U', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Dr. V. K. Somasekhar Srinivas', 126, 'Thursday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (399, 'SCH-4SGW1OB', 46, '22MM101405', 'Numerical Methods, Probability and Statistics', 'Dr. V. K. Somasekhar Srinivas', 126, 'Thursday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (400, 'SCH-5890E0D', 46, '22IT101001', 'Software Engineering', 'Ms. N. Nalini', 126, 'Thursday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (401, 'SCH-HP9LM2D', 46, '22IT101001', 'Software Engineering', 'Ms. N. Nalini', 126, 'Thursday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (402, 'SCH-QYJRSRL', 46, '22CS102035S', 'Competitive Programming', 'Industry Trainer-CT1', 190, 'Friday', '09:00', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (403, 'SCH-MKJTJYV', 46, '22LG101702S', 'Quantitative Aptitude and Verbal Ability', 'Industry Trainer-QT1', 234, 'Friday', '11:10', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (404, 'SCH-C21R647', 46, '22CB102002', 'Computer Networks', 'Dr. T.V.V. Sathya Narayana', 126, 'Friday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (405, 'SCH-DE18QE9', 46, '22AB107601', 'NSS Activities', 'TBA', 126, 'Saturday', '09:00', '09:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (406, 'SCH-KVZKJAL', 46, '22AB107601', 'NSS Activities', 'TBA', 126, 'Saturday', '09:55', '10:50', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (407, 'SCH-S3S59F1', 46, '22AB107601', 'NSS Activities', 'TBA', 126, 'Saturday', '11:10', '12:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (408, 'SCH-QMHXD9H', 46, '22AB107601', 'NSS Activities', 'TBA', 126, 'Saturday', '12:05', '13:00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (409, 'SCH-ZPOBIJJ', 46, '22AB107601', 'NSS Activities', 'TBA', 126, 'Saturday', '14:15', '15:10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.schedules VALUES (410, 'SCH-H8NLRWT', 46, '22AB107601', 'NSS Activities', 'TBA', 126, 'Saturday', '15:10', '16:05', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);


--
-- Data for Name: schools; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.schools VALUES (1, 'SCH-ADMIN', 'Central Administration', 'Administration', 'Administrative and support departments such as Accounts, Transport, Exams, Library, and Establishment');
INSERT INTO public.schools VALUES (2, 'SCH-ONLINE', 'Centre for Distance and Online Education', 'Distance and Online Education', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (3, 'SCH-FILM', 'MB Film Academy', 'Film Academy', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (4, 'SCH-AGRI', 'School of Agriculture', 'Agriculture', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (5, 'SCH-ART', 'School of Art and Design', 'Arts and Design', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (6, 'SCH-COM', 'School of Commerce and Management', 'Commerce and Management', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (7, 'SCH-COMP', 'School of Computing', 'Computing', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (8, 'SCH-ENG', 'School of Engineering', 'Engineering', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (9, 'SCH-LAS', 'School of Liberal Arts and Sciences', 'Liberal Arts and Sciences', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (10, 'SCH-MEDIA', 'School of Media Studies', 'Media Studies', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (11, 'SCH-NURS', 'School of Nursing', 'Nursing', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (12, 'SCH-PARAMED', 'School of Paramedical & Health Sciences', 'Paramedical and Health Sciences', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (13, 'SCH-PHARMA', 'School Of Pharmaceutical Science', 'Pharmacy', 'Programs from MBU program list');
INSERT INTO public.schools VALUES (14, 'SCH-SVEC', 'Sree Vidyanikethan Engineering College', 'Engineering', 'SVEC institution for Polytechnic and related departments');


--
-- Data for Name: timing_profiles; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.users VALUES (1, 'Master Admin', 'ADMIN001', NULL, NULL, 'Administrator', 'admin@smartcampus.ai', NULL, '$2b$10$i2f02nf1v1E4C15Lguqs0OjcwVID54DYwKfRDvVDHsHsQHHNCMMXK', NULL, NULL, NULL, 0, '2026-04-22 20:17:51.969651', NULL, NULL, NULL);


--
-- Name: academic_calendars_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.academic_calendars_id_seq', 1, false);


--
-- Name: batch_room_allocations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.batch_room_allocations_id_seq', 1, false);


--
-- Name: blocks_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.blocks_id_seq', 7, true);


--
-- Name: bookings_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.bookings_id_seq', 1, false);


--
-- Name: buildings_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.buildings_id_seq', 5, true);


--
-- Name: campuses_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.campuses_id_seq', 1, true);


--
-- Name: department_allocations_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.department_allocations_id_seq', 65, true);


--
-- Name: departments_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.departments_id_seq', 78, true);


--
-- Name: equipment_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.equipment_id_seq', 1, false);


--
-- Name: floors_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.floors_id_seq', 27, true);


--
-- Name: maintenance_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.maintenance_id_seq', 1, false);


--
-- Name: notifications_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.notifications_id_seq', 1, false);


--
-- Name: reset_tokens_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.reset_tokens_id_seq', 1, false);


--
-- Name: rooms_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.rooms_id_seq', 568, true);


--
-- Name: schedules_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.schedules_id_seq', 410, true);


--
-- Name: schools_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.schools_id_seq', 14, true);


--
-- Name: timing_profiles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.timing_profiles_id_seq', 1, false);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.users_id_seq', 1, true);


--
-- Name: academic_calendars academic_calendars_calendar_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_calendars
    ADD CONSTRAINT academic_calendars_calendar_id_key UNIQUE (calendar_id);


--
-- Name: academic_calendars academic_calendars_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_calendars
    ADD CONSTRAINT academic_calendars_pkey PRIMARY KEY (id);


--
-- Name: batch_room_allocations batch_room_allocations_allocation_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.batch_room_allocations
    ADD CONSTRAINT batch_room_allocations_allocation_id_key UNIQUE (allocation_id);


--
-- Name: batch_room_allocations batch_room_allocations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.batch_room_allocations
    ADD CONSTRAINT batch_room_allocations_pkey PRIMARY KEY (id);


--
-- Name: blocks blocks_block_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks
    ADD CONSTRAINT blocks_block_id_key UNIQUE (block_id);


--
-- Name: blocks blocks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks
    ADD CONSTRAINT blocks_pkey PRIMARY KEY (id);


--
-- Name: bookings bookings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_pkey PRIMARY KEY (id);


--
-- Name: bookings bookings_request_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_request_id_key UNIQUE (request_id);


--
-- Name: buildings buildings_building_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buildings
    ADD CONSTRAINT buildings_building_id_key UNIQUE (building_id);


--
-- Name: buildings buildings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buildings
    ADD CONSTRAINT buildings_pkey PRIMARY KEY (id);


--
-- Name: campuses campuses_campus_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campuses
    ADD CONSTRAINT campuses_campus_id_key UNIQUE (campus_id);


--
-- Name: campuses campuses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.campuses
    ADD CONSTRAINT campuses_pkey PRIMARY KEY (id);


--
-- Name: department_allocations department_allocations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.department_allocations
    ADD CONSTRAINT department_allocations_pkey PRIMARY KEY (id);


--
-- Name: departments departments_department_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.departments
    ADD CONSTRAINT departments_department_id_key UNIQUE (department_id);


--
-- Name: departments departments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.departments
    ADD CONSTRAINT departments_pkey PRIMARY KEY (id);


--
-- Name: equipment equipment_equipment_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_equipment_id_key UNIQUE (equipment_id);


--
-- Name: equipment equipment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_pkey PRIMARY KEY (id);


--
-- Name: floors floors_floor_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.floors
    ADD CONSTRAINT floors_floor_id_key UNIQUE (floor_id);


--
-- Name: floors floors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.floors
    ADD CONSTRAINT floors_pkey PRIMARY KEY (id);


--
-- Name: maintenance maintenance_maintenance_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance
    ADD CONSTRAINT maintenance_maintenance_id_key UNIQUE (maintenance_id);


--
-- Name: maintenance maintenance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance
    ADD CONSTRAINT maintenance_pkey PRIMARY KEY (id);


--
-- Name: notification_reads notification_reads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_reads
    ADD CONSTRAINT notification_reads_pkey PRIMARY KEY (notification_id, user_id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: reset_tokens reset_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reset_tokens
    ADD CONSTRAINT reset_tokens_pkey PRIMARY KEY (id);


--
-- Name: rooms rooms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (id);


--
-- Name: rooms rooms_room_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_room_id_key UNIQUE (room_id);


--
-- Name: schedules schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_pkey PRIMARY KEY (id);


--
-- Name: schedules schedules_schedule_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_schedule_id_key UNIQUE (schedule_id);


--
-- Name: schools schools_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schools
    ADD CONSTRAINT schools_pkey PRIMARY KEY (id);


--
-- Name: schools schools_school_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schools
    ADD CONSTRAINT schools_school_id_key UNIQUE (school_id);


--
-- Name: timing_profiles timing_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.timing_profiles
    ADD CONSTRAINT timing_profiles_pkey PRIMARY KEY (id);


--
-- Name: timing_profiles timing_profiles_profile_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.timing_profiles
    ADD CONSTRAINT timing_profiles_profile_id_key UNIQUE (profile_id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_employee_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_employee_id_key UNIQUE (employee_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: academic_calendars academic_calendars_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_calendars
    ADD CONSTRAINT academic_calendars_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(id);


--
-- Name: academic_calendars academic_calendars_school_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_calendars
    ADD CONSTRAINT academic_calendars_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id);


--
-- Name: academic_calendars academic_calendars_timing_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_calendars
    ADD CONSTRAINT academic_calendars_timing_profile_id_fkey FOREIGN KEY (timing_profile_id) REFERENCES public.timing_profiles(id);


--
-- Name: batch_room_allocations batch_room_allocations_academic_calendar_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.batch_room_allocations
    ADD CONSTRAINT batch_room_allocations_academic_calendar_id_fkey FOREIGN KEY (academic_calendar_id) REFERENCES public.academic_calendars(id);


--
-- Name: batch_room_allocations batch_room_allocations_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.batch_room_allocations
    ADD CONSTRAINT batch_room_allocations_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(id);


--
-- Name: batch_room_allocations batch_room_allocations_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.batch_room_allocations
    ADD CONSTRAINT batch_room_allocations_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id);


--
-- Name: batch_room_allocations batch_room_allocations_school_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.batch_room_allocations
    ADD CONSTRAINT batch_room_allocations_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id);


--
-- Name: blocks blocks_building_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blocks
    ADD CONSTRAINT blocks_building_id_fkey FOREIGN KEY (building_id) REFERENCES public.buildings(id);


--
-- Name: bookings bookings_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(id);


--
-- Name: bookings bookings_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id);


--
-- Name: buildings buildings_campus_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buildings
    ADD CONSTRAINT buildings_campus_id_fkey FOREIGN KEY (campus_id) REFERENCES public.campuses(id);


--
-- Name: department_allocations department_allocations_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.department_allocations
    ADD CONSTRAINT department_allocations_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(id);


--
-- Name: department_allocations department_allocations_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.department_allocations
    ADD CONSTRAINT department_allocations_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id);


--
-- Name: department_allocations department_allocations_school_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.department_allocations
    ADD CONSTRAINT department_allocations_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id);


--
-- Name: departments departments_school_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.departments
    ADD CONSTRAINT departments_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id);


--
-- Name: equipment equipment_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id);


--
-- Name: floors floors_block_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.floors
    ADD CONSTRAINT floors_block_id_fkey FOREIGN KEY (block_id) REFERENCES public.blocks(id);


--
-- Name: maintenance maintenance_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance
    ADD CONSTRAINT maintenance_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id);


--
-- Name: notification_reads notification_reads_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_reads
    ADD CONSTRAINT notification_reads_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(id);


--
-- Name: notification_reads notification_reads_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_reads
    ADD CONSTRAINT notification_reads_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: rooms rooms_floor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_floor_id_fkey FOREIGN KEY (floor_id) REFERENCES public.floors(id);


--
-- Name: rooms rooms_parent_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_parent_room_id_fkey FOREIGN KEY (parent_room_id) REFERENCES public.rooms(id);


--
-- Name: schedules schedules_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(id);


--
-- Name: schedules schedules_room_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_room_id_fkey FOREIGN KEY (room_id) REFERENCES public.rooms(id);


--
-- Name: timing_profiles timing_profiles_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.timing_profiles
    ADD CONSTRAINT timing_profiles_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(id);


--
-- Name: timing_profiles timing_profiles_school_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.timing_profiles
    ADD CONSTRAINT timing_profiles_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id);


--
-- PostgreSQL database dump complete
--



