## developers

| Check | Result | Seen |
|---|---|---|
| the docs open | pass |  |
| the code follows what is typed, the plus sign written right | pass | curl "https://onus.social/api/v1/songs?q=night%20bus&ai_label=AI%2BHuman" \ -H "Authorization: Bearer onus_your_key" |
| no key: it says what to do | pass |  |
| a wrong key gets the error, as a caller would | pass |  |
| a good key gets a live answer and what is left | pass |  |
| the call reached the database with its filters | pass | {"q":"night bus","ai_label":"AI+Human"} |
| the real key is never in the code to copy | pass |  |
| one language for the whole page | pass | 10 |
| the search finds the limits | pass |  |
| Enter goes there | pass |  |
| the OpenAPI file is there | pass | 3.1.0 |
| Settings has the switch, on | pass |  |
| the admin page draws | pass | API |
| docs fit 320x640 | pass | 0 |
| docs fit 390x844 | pass | 0 |
| docs fit 768x830 | pass | 0 |
| docs fit 844x390 | pass | 0 |
| no errors on the pages | pass |  |
