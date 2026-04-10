# Notion Database Schemas

## 1. Inbox

| Property | Type    | Notes                                     |
|----------|---------|-------------------------------------------|
| Name     | Title   | The captured text                         |
| Source   | Select  | Telegram, Web, Email, Manual              |
| Status   | Select  | Unprocessed, Processed, Archived          |
| Created  | Created time | Auto                               |
| Notes    | Text    | Optional context                          |

## 2. Tasks

| Property | Type     | Notes                                                  |
|----------|----------|--------------------------------------------------------|
| Task     | Title    |                                                        |
| Project  | Relation | → Projects DB                                          |
| Status   | Select   | Not started, In progress, Done, Blocked                |
| Priority | Select   | P1-Critical, P2-High, P3-Medium, P4-Low                |
| Due date | Date     |                                                        |
| Area     | Select   | Work, Study, Personal, Health, Finance                 |
| Created  | Created time |                                                    |

## 3. Goals

| Property    | Type   | Notes                                                              |
|-------------|--------|--------------------------------------------------------------------|
| Goal        | Title  |                                                                    |
| Area        | Select | Career, Health, Finance, Relationships, Learning, Creativity       |
| Timeframe   | Select | Weekly, Monthly, Quarterly, Annual, 5-year                         |
| Status      | Select | Active, Achieved, Paused, Dropped                                  |
| Progress    | Number | 0–100 (percent)                                                    |
| Key results | Text   | Measurable outcomes                                                |
| Review date | Date   | Next scheduled review                                              |

## 4. Projects

| Property    | Type     | Notes                              |
|-------------|----------|------------------------------------|
| Name        | Title    |                                    |
| Status      | Select   | Active, On hold, Completed, Archived |
| Area        | Select   | Work, Personal, Study, Health      |
| Goal        | Relation | → Goals DB                         |
| Start date  | Date     |                                    |
| Target date | Date     |                                    |
| Description | Text     |                                    |

## 5. Habits

| Property | Type     | Notes                    |
|----------|----------|--------------------------|
| Habit    | Title    | e.g. "Morning run"       |
| Date     | Date     |                          |
| Done     | Checkbox |                          |
| Notes    | Text     | Optional                 |
| Streak   | Number   | Computed or manual       |

## 6. Sport / Workouts

| Property       | Type   | Notes                              |
|----------------|--------|------------------------------------|
| Activity       | Title  | e.g. "5km run"                     |
| Type           | Select | Run, Gym, Cycling, Swimming, Football, Other |
| Date           | Date   |                                    |
| Duration (min) | Number |                                    |
| Distance (km)  | Number | Optional                           |
| Notes          | Text   | How it felt, PRs, etc.             |
