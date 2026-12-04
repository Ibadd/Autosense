# AUTOSENSE — PROJECT MASTER PLAN
### AI-Assisted Vehicle Maintenance Management Platform

**Project Name:** AutoSense  
**Project Type:** Web Application / SaaS  
**Project Status:** Early Planning / Pre-Development  
**Primary Framework:** React + TypeScript + Vite  
**Database & Backend:** Supabase (PostgreSQL)  
**Development Approach:** AI-Assisted Development  
**Target Platform:** Responsive Web Application

---

# 1. Project Overview

## What is AutoSense?

AutoSense is a web-based vehicle maintenance management platform designed to help vehicle owners monitor, organize, and manage their vehicle maintenance activities in one centralized application.

The primary goal is to make vehicle maintenance more organized, transparent, and easier to manage, especially for owners of used vehicles and older cars that may have incomplete maintenance histories.

AutoSense allows users to register their vehicles, maintain service records, configure maintenance schedules, monitor odometer readings, track maintenance expenses, and receive reminders when maintenance is approaching or overdue.

The application will initially focus on conventional vehicle maintenance tracking. AI-powered capabilities will be introduced gradually to improve data entry, document processing, and maintenance insights.

**Important product direction:** AutoSense is not intended to be an AI chatbot or an automated vehicle diagnostic system. Its core value is a reliable vehicle maintenance record and management system, with AI serving as an additional layer of intelligence.

# 2. Problem Statement

Vehicle owners frequently encounter several maintenance-related problems:

1. **Scattered maintenance records:** Service history is often stored in paper receipts, workshop invoices, WhatsApp conversations, or personal notes.
2. **Forgotten maintenance schedules:** Owners may forget when engine oil, transmission fluid, filters, coolant, or other components were last serviced.
3. **Unclear maintenance history:** Used-car owners may not know which components have been replaced or when previous maintenance was performed.
4. **Difficult expense tracking:** Vehicle maintenance expenses are rarely documented consistently, making it difficult to understand long-term ownership costs.
5. **Limited maintenance awareness:** Some owners do not know which maintenance items should be monitored or how to establish appropriate maintenance intervals.

AutoSense aims to address these problems through a centralized, structured, and user-friendly platform.

# 3. Product Vision and Objectives

The long-term vision is to make AutoSense a digital maintenance companion for vehicle owners.

The application should allow users to answer questions such as:

- What maintenance has my vehicle received?
- When was the engine oil last replaced?
- How many kilometers have passed since the last service?
- Which maintenance items are approaching their due dates?
- How much have I spent on vehicle maintenance?
- Which components have incomplete or unknown maintenance histories?
- What maintenance should I prioritize next?

## Primary Objectives

- Provide a centralized vehicle maintenance history.
- Make maintenance schedules configurable and easy to monitor.
- Track vehicle maintenance expenses.
- Support multiple vehicles under one user account.
- Provide reliable maintenance calculations.
- Introduce AI features that reduce manual work and improve data management.
- Build a scalable architecture that supports future integrations.

# 4. Target Users

The initial target audience includes:

**1. Individual Vehicle Owners**
People who want to maintain organized service records and avoid forgetting scheduled maintenance.

**2. Used-Car Owners**
People who own older vehicles or second-hand cars and need to establish a new maintenance history.

**3. Car Enthusiasts**
People who regularly maintain their vehicles and want detailed records of replacement parts, service intervals, and expenses.

**4. Multi-Vehicle Owners**
People who manage more than one vehicle and need a centralized maintenance dashboard.

The initial development and testing will use a personal vehicle profile as a real-world test case, but the application itself must remain generic and support different vehicle makes, models, years, and configurations.

# 5. Core Product Principles

The following principles must guide all development decisions.

### 5.1 Data Reliability First

Maintenance records and calculations must be reliable.

Do not use an LLM for calculations that can be handled deterministically using TypeScript.

### 5.2 User-Controlled Maintenance Schedules

Maintenance intervals must be configurable.

Do not assume that every vehicle uses the same service intervals. Different engines, model years, operating conditions, and manufacturer recommendations may require different intervals.

### 5.3 AI as an Assistant, Not an Authority

AI may assist with extracting, organizing, and interpreting information.

AI-generated data must be reviewable and confirmed by the user before being saved.

### 5.4 Vehicle-Agnostic Architecture

The application must not be hardcoded for a specific vehicle or manufacturer.

It should support different vehicle types and allow users to configure their own maintenance items.

### 5.5 Incremental Development

Build a working application in small, testable stages.

Avoid implementing every planned feature simultaneously.

# 6. Technology Stack

The initial technology stack is as follows.

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React | User interface |
| Language | TypeScript | Type safety |
| Build Tool | Vite | Development and production build |
| Styling | Tailwind CSS | Responsive styling |
| UI Components | shadcn/ui | Reusable interface components |
| Icons | Lucide React | Interface icons |
| Charts | Recharts | Maintenance and expense visualization |
| Routing | React Router | Application navigation |
| Database | Supabase PostgreSQL | Persistent data storage |
| Authentication | Supabase Auth | User authentication |
| File Storage | Supabase Storage | Service receipts and documents |
| Backend Functions | Supabase Edge Functions | Future server-side AI processing |
| Form Validation | Zod | Input validation |
| Hosting | Vercel | Application deployment |
| Version Control | Git and GitHub | Source code management |

Use current stable and compatible package versions. Verify installation instructions against official documentation rather than relying on outdated examples.

# 7. Data Sources and Database Strategy

An important architectural decision is that AutoSense will not initially depend on an external vehicle database.

Supabase will be the application's primary database, but it will not automatically provide vehicle specifications or service histories.

Data will come from the following sources:

| Data | Source |
|---|---|
| Vehicle information | User input |
| Vehicle mileage | User input |
| Maintenance history | User input |
| Maintenance expenses | User input |
| Maintenance intervals | Owner's manual, verified manufacturer information, or user configuration |
| Service receipts | User-uploaded documents |
| Future OBD data | Imported diagnostic files or compatible hardware |

The application may eventually introduce vehicle templates, but these must be based on verified information.

Do not invent manufacturer maintenance intervals or automatically assign unverified recommendations.

## Initial Database Structure

Use PostgreSQL through Supabase.

The proposed initial tables are:

### A. vehicles

Stores registered vehicle information.

Suggested fields:

- id
- owner_id
- make
- model
- model_year
- variant
- engine
- transmission
- fuel_type
- created_at
- updated_at

### B. odometer_readings

Stores vehicle mileage history.

Suggested fields:

- id
- vehicle_id
- reading_date
- odometer_km
- source
- notes
- created_at

The latest valid odometer reading will be used as the current vehicle mileage.

### C. maintenance_schedules

Stores configurable maintenance schedules for each vehicle.

Suggested fields:

- id
- vehicle_id
- item_name
- category
- interval_km
- interval_months
- due_soon_threshold_km
- due_soon_threshold_days
- baseline_last_service_date
- baseline_last_service_odometer_km
- schedule_source_note
- is_active
- created_at
- updated_at

Interval values may be null when the user does not know or does not want to configure a particular interval.

### D. maintenance_records

Stores completed maintenance activities and service history.

Suggested fields:

- id
- vehicle_id
- maintenance_schedule_id
- service_date
- odometer_km
- title
- category
- description
- workshop_name
- cost_amount
- currency_code
- is_completed
- receipt_path
- notes
- created_at
- updated_at

A maintenance record may optionally be associated with a maintenance schedule.

When several maintenance items are serviced during one workshop visit, users may initially create separate records using the same service date and workshop information.

### Database Relationships

- One user can own multiple vehicles.
- One vehicle can have multiple odometer readings.
- One vehicle can have multiple maintenance schedules.
- One vehicle can have multiple maintenance records.
- A maintenance schedule can have multiple historical maintenance records.
- A maintenance record can optionally be associated with a maintenance schedule.

Use UUID identifiers and appropriate foreign keys.

All user-owned data must be protected by Supabase Row Level Security (RLS). Users must only be able to access their own vehicles and related records.

# 8. Core Features — MVP

The first development milestone should focus on the following features.

## 8.1 User Authentication

Users should be able to:

- Register an account.
- Log in and log out.
- Access their own vehicle records.
- Maintain persistent data across sessions.

Use Supabase Auth.

## 8.2 Vehicle Management

Users should be able to:

- Add a vehicle.
- Edit vehicle information.
- View vehicle details.
- Delete a vehicle with appropriate confirmation.
- Manage multiple vehicles.

Vehicle information should include make, model, year, engine, transmission, and other relevant optional details.

Do not require users to fill every field.

## 8.3 Vehicle Dashboard

Each vehicle should have its own dashboard.

The dashboard should display:

- Vehicle identification.
- Current odometer reading.
- Upcoming maintenance.
- Overdue maintenance.
- Recent service history.
- Total maintenance expenses.
- Maintenance activity overview.

The dashboard should provide a quick understanding of the vehicle's maintenance condition.

## 8.4 Maintenance Schedule Management

Users should be able to configure maintenance schedules for individual components.

Examples of maintenance items:

- Engine oil
- Oil filter
- Air filter
- Transmission fluid / ATF
- Coolant
- Brake fluid
- Spark plugs
- Drive belts
- Timing belt or timing chain
- Tires
- Battery

These are suggested item names, not automatic manufacturer recommendations.

Users should be able to configure:

- Maintenance item name.
- Maintenance category.
- Service interval in kilometers.
- Service interval in months.
- Last known service date.
- Last known service odometer.
- Upcoming maintenance warning thresholds.

Allow users to create custom maintenance items.

## 8.5 Maintenance History

Users should be able to record maintenance activities.

Each record should support:

- Service date.
- Vehicle mileage at the time of service.
- Maintenance item.
- Description.
- Workshop name.
- Maintenance cost.
- Currency.
- Additional notes.
- Optional receipt attachment.

Users should be able to create, edit, view, and delete records.

When a completed record is linked to a maintenance schedule, it should update the corresponding maintenance baseline used for future calculations.

Historical records must remain available.

## 8.6 Odometer Management

Users should be able to update their vehicle's current mileage.

The application should:

- Save mileage readings with dates.
- Display the latest valid reading.
- Validate that new readings do not unexpectedly decrease.
- Allow correction of incorrect entries through an explicit edit process.
- Use mileage data for maintenance calculations.

## 8.7 Maintenance Expense Tracking

Track maintenance-related expenses.

The dashboard should be able to calculate:

- Total maintenance expenses.
- Monthly maintenance expenses.
- Expense history.
- Expenses by maintenance category.
- Average recorded maintenance costs where sufficient data exists.

Use the recorded maintenance costs as the source of truth.

Do not mix fuel, insurance, taxes, or other general vehicle ownership expenses into the initial maintenance expense feature.

# 9. Maintenance Processing Engine

This is one of the most important parts of AutoSense.

Maintenance calculations should be implemented using deterministic TypeScript functions.

Do not use AI or LLM calls for these calculations.

## Calculation Logic

For mileage-based maintenance:

Next due mileage = Last completed mileage + Maintenance interval.

Remaining mileage = Next due mileage - Current mileage.

For time-based maintenance:

Next due date = Last completed date + Maintenance interval in months.

The system should compare the current date and odometer reading against the calculated thresholds.

## Maintenance Statuses

The application should support the following statuses:

- **Up to Date:** Maintenance is not approaching its configured due threshold.
- **Due Soon:** Maintenance is approaching its due mileage or date.
- **Due:** A configured maintenance threshold has been reached.
- **Overdue:** A configured maintenance threshold has been passed.
- **Unknown:** There is insufficient historical or mileage information to calculate the status.
- **Inactive:** The maintenance schedule has been disabled by the user.

## Important Calculation Rules

1. If both mileage and time intervals are configured, maintenance should become due when either threshold is reached.
2. If only one interval is configured, calculate using that interval.
3. If the last service date or mileage is unknown, do not fabricate a baseline.
4. If current mileage is missing, do not incorrectly mark mileage-based maintenance as up to date.
5. If some required data is missing, clearly communicate that the schedule needs additional information.
6. Due-soon thresholds should be configurable.
7. Editing a historical service record must trigger recalculation.
8. Calculations must be tested for boundary conditions, invalid values, and missing data.

The processing engine should be implemented as reusable, independently testable TypeScript functions.

The application should recalculate statuses when relevant vehicle or maintenance data changes and when the dashboard is loaded.

Background notifications are not required for the initial MVP.

# 10. AI Integration — Future Development

AI is part of the long-term product vision, but it is not a requirement for the initial MVP.

The first AI feature should be **Smart Service Entry**.

## 10.1 Smart Service Entry

Users should be able to enter maintenance information using natural language.

Example input:

"I replaced the engine oil with Shell Helix HX6 10W-40 and replaced the oil filter. Total cost was Rp450,000."

The AI should extract structured information such as:

- Maintenance item.
- Product or component name.
- Description.
- Cost.
- Currency.
- Service date, if provided.
- Odometer, if provided.

The AI should return structured JSON that follows a predefined schema.

The extracted information must be displayed in an editable confirmation form.

Users must confirm the information before it is saved to Supabase.

The AI must never silently invent missing dates, mileage readings, or costs.

## 10.2 Receipt and Invoice Extraction

A future version may support uploading service receipts and workshop invoices.

AI-powered document processing could extract:

- Workshop name.
- Service date.
- Vehicle mileage.
- Replaced components.
- Service descriptions.
- Itemized costs.
- Total expenses.

The extracted information must be reviewable before saving.

## 10.3 AI Maintenance Insights

A later version may analyze maintenance history to provide:

- Maintenance summaries.
- Expense trends.
- Repeated component replacement patterns.
- Missing maintenance records.
- Suggestions for organizing maintenance priorities.

AI recommendations must be grounded in available vehicle records and clearly distinguish facts from assumptions.

## 10.4 AI Vehicle Diagnostics — Long-Term Possibility

Vehicle diagnostics are explicitly outside the initial MVP.

A future diagnostic assistance feature may analyze:

- User-reported vehicle symptoms.
- OBD-II diagnostic trouble codes.
- Available sensor readings.
- Historical maintenance records.
- Relevant technical documentation.

However, AI diagnostics must not claim to identify a failed component with certainty based solely on symptoms or error codes.

Any future diagnostic feature must communicate uncertainty, provide supporting evidence, identify missing information, and recommend appropriate physical inspections.

It must never replace professional mechanical inspection.

# 11. Future OBD-II Integration

OBD-II integration is a possible future development direction.

The first implementation should support CSV imports from compatible diagnostic applications.

Potential parameters include:

- Engine RPM.
- Engine coolant temperature.
- Vehicle speed.
- Intake air temperature.
- Mass airflow.
- Short-term fuel trim.
- Long-term fuel trim.
- Diagnostic trouble codes.

The application may visualize historical sensor readings using charts.

Live Bluetooth integration with ELM327 adapters is a separate and more complex feature.

Browser compatibility and adapter protocols must be investigated before implementation.

Do not make live OBD connectivity a dependency of the initial product.

# 12. Application Structure and User Interface

The application should use a clean, modern, responsive dashboard design.

The interface should prioritize usability, readability, and clear maintenance information.

## Proposed Navigation

**1. Dashboard**
- Overall vehicle overview.
- Maintenance status.
- Upcoming maintenance.
- Recent activities.
- Expense summary.

**2. My Garage**
- Registered vehicles.
- Add vehicle.
- Vehicle details.

**3. Maintenance**
- Maintenance schedules.
- Maintenance history.
- Add maintenance record.
- Upcoming and overdue items.

**4. Expenses**
- Maintenance spending.
- Monthly summaries.
- Expense breakdown.

**5. Settings**
- User account.
- Preferences.
- Currency and regional settings.

Navigation should be responsive and suitable for both desktop and mobile browsers.

The UI should use reusable components and consistent design tokens.

Do not create unnecessary visual complexity or excessive animations.

# 13. Development Roadmap

Development should be divided into independent milestones.

## Phase 0 — Project Foundation

- Initialize React + Vite + TypeScript.
- Configure Tailwind CSS.
- Configure shadcn/ui.
- Establish folder structure.
- Set up Git and GitHub.
- Create initial application layout.
- Configure environment variables.
- Document architectural decisions.

**Expected result:** A clean and runnable React application.

## Phase 1 — Core Application

- Implement authentication.
- Connect Supabase.
- Create database migrations.
- Configure Row Level Security.
- Implement vehicle management.
- Build the vehicle dashboard.
- Implement odometer management.

**Expected result:** Users can register and manage their vehicles.

## Phase 2 — Maintenance Management

- Implement maintenance schedules.
- Build maintenance record CRUD.
- Implement the maintenance processing engine.
- Add upcoming and overdue status indicators.
- Add maintenance history.
- Implement maintenance expense tracking.

**Expected result:** A fully functional maintenance tracking application without AI dependencies.

## Phase 3 — Dashboard and Data Visualization

- Improve dashboard summaries.
- Add maintenance charts.
- Add expense charts.
- Improve filters and search.
- Improve mobile responsiveness.
- Add empty states and error handling.

**Expected result:** A polished and practical application.

## Phase 4 — AI Integration

- Implement Smart Service Entry.
- Connect an LLM API through secure server-side functions.
- Add structured output validation.
- Implement user confirmation workflows.
- Add receipt extraction as a separate feature.

**Expected result:** AI-assisted maintenance data management.

## Phase 5 — Advanced Features

- OBD CSV import.
- Sensor data visualization.
- Advanced maintenance insights.
- More comprehensive vehicle analytics.
- Optional reminders and notifications.

**Expected result:** An expanded vehicle maintenance platform.

## Phase 6 — Long-Term Development

- Investigate live OBD-II integration.
- Explore vehicle-specific maintenance templates.
- Explore AI-assisted diagnostics with appropriate safety controls.
- Investigate potential SaaS monetization.
- Consider additional integrations based on actual user needs.

These phases are a roadmap, not a requirement to implement everything. Each phase should be independently functional and tested before moving forward.

# 14. Security and Technical Requirements

Security and data integrity must be considered from the beginning.

Requirements:

- Enable Supabase RLS on every user-owned table.
- Ensure users can only access their own records.
- Never expose Supabase secret or service-role keys in frontend code.
- Store environment variables outside source control.
- Provide an `.env.example` file without real credentials.
- Validate all user input.
- Handle API errors gracefully.
- Use proper database foreign keys and constraints.
- Implement loading, empty, and error states.
- Avoid storing unnecessary personal information.
- Protect uploaded receipts and documents with appropriate access policies.

# 15. Testing and Quality Assurance

Testing should be part of every development phase.

Important test cases include:

**Vehicle Management**
- Create a vehicle.
- Edit vehicle information.
- Delete a vehicle.
- Prevent unauthorized access.

**Maintenance Schedules**
- Create a mileage-based schedule.
- Create a time-based schedule.
- Create a schedule using both intervals.
- Handle missing last-service information.
- Handle disabled schedules.

**Maintenance Calculations**
- Correct remaining mileage.
- Correct due date.
- Due-soon boundary.
- Due boundary.
- Overdue boundary.
- Missing odometer reading.
- Incorrect historical readings.
- Recalculation after editing a service record.

**Data Security**
- Users cannot access another user's vehicles.
- Users cannot modify another user's maintenance records.
- Database policies are tested for read, insert, update, and delete operations.

Use appropriate unit, integration, and end-to-end testing tools.

# 16. Development Guidelines for AI Coding Agents

This project will be developed with assistance from AI coding tools such as OpenAI Codex, Claude Code, and Google Antigravity.

All agents must follow the same project specification.

## General Instructions

1. Read and understand the project specification before making changes.
2. Inspect the existing repository and dependencies before creating or modifying files.
3. Do not assume that the repository is empty.
4. Do not implement the entire roadmap in one operation.
5. Work incrementally and keep each implementation focused.
6. Explain important architectural decisions.
7. Prefer simple, maintainable, reusable code.
8. Use TypeScript strict typing where practical.
9. Avoid unnecessary dependencies and overengineering.
10. Follow current official documentation for external libraries and APIs.
11. Never expose API keys or credentials.
12. Do not invent vehicle specifications or manufacturer maintenance intervals.
13. Do not introduce AI features before their designated development phase.
14. Run relevant tests, type checks, linting, and production builds after implementation.
15. Document important changes and update the project documentation.
16. Do not commit, push, or perform destructive operations without explicit approval.

## Expected Development Workflow

For every development milestone:

1. Understand the requirements.
2. Inspect the existing implementation.
3. Propose a technical implementation plan.
4. Identify affected files and database changes.
5. Implement the feature.
6. Run tests and verify functionality.
7. Report completed work, remaining issues, and next steps.

If requirements are ambiguous, explain the ambiguity and propose a solution rather than silently making major architectural decisions.

The project specification is the primary source of truth.

# 17. Expected Project Deliverables

The repository should eventually contain:

- A functional React web application.
- A documented and version-controlled database schema.
- Supabase migrations.
- Secure authentication and database policies.
- A reusable maintenance calculation engine.
- Vehicle management functionality.
- Maintenance schedule and history management.
- Expense tracking.
- Automated tests.
- Deployment configuration.
- A comprehensive README.
- Technical documentation.
- A development roadmap.

# 18. Definition of MVP Completion

The first MVP is considered complete when:

1. A user can register and log in.
2. A user can add and manage vehicles.
3. A user can update vehicle mileage.
4. A user can configure maintenance schedules.
5. A user can record completed maintenance.
6. The application correctly calculates maintenance status.
7. The dashboard displays upcoming and overdue maintenance.
8. Users can review their maintenance history.
9. Users can monitor maintenance expenses.
10. User data is securely isolated.
11. The application works reliably on desktop and mobile browsers.
12. The application is deployed and accessible online.

AI integration is not required for MVP completion.

---

# 19. Final Product Direction

AutoSense should evolve into a reliable digital maintenance companion rather than an application that simply generates AI responses.

The immediate priority is to establish a solid maintenance management foundation.

The long-term opportunity is to combine structured vehicle history, intelligent data extraction, sensor information, and AI-powered maintenance insights into one platform.

The product should always prioritize data accuracy, transparency, user control, and practical usefulness.

**Build the foundation first. Add intelligence second. Scale based on real user needs.**

---

# 20. Initial Instructions for the AI Coding Agent

After reading this document, do not immediately start implementing the entire application.

First, perform the following tasks:

1. Analyze the project requirements and identify the core technical components.
2. Propose the recommended React application architecture and folder structure.
3. Review the proposed database schema and identify potential improvements.
4. Define the initial UI pages and user flows.
5. Identify the dependencies and libraries required for Phase 0 and Phase 1.
6. Identify technical risks, missing requirements, and potential implementation challenges.
7. Create a prioritized development plan with clear milestones.

Present your proposed architecture and implementation plan before making major code changes.

The immediate objective is to prepare a clean, maintainable foundation for AutoSense, then proceed with the MVP in small, verifiable steps.

**Do not skip planning, do not overengineer, and do not implement future AI diagnostic features prematurely.**