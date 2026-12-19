## Date and cancellation behavior

WakaTime reports the time window as ISO timestamps plus the timezone used for aggregation. Format the dates in that zone when valid and identify a UTC fallback. Keep a date-only provider value as a calendar date. The card does not use wall-clock time to reconstruct missing bounds or display the profile's timezone identifier. [WakaTime Stats API](https://wakatime.com/developers#stats)

Use the run's abort signal for waiting on DNS, cached results, downloading the current response, and sleeping between retries. A DNS lookup already dispatched to the host resolver may finish asynchronously. A canceled run abandons its result without starting an HTTP call.
