import { HttpMethod, Type } from "@/Utils/request/types";

import {
  IndicatorRadarResponse,
  IndicatorRollupResponse,
  IndicatorSummaryResponse,
  IndicatorTimeseriesResponse,
} from "./indicators";

export default {
  summary: {
    path: "/api/indicators/summary/",
    method: HttpMethod.GET,
    TRes: Type<IndicatorSummaryResponse>(),
  },
  timeseries: {
    path: "/api/indicators/timeseries/",
    method: HttpMethod.GET,
    TRes: Type<IndicatorTimeseriesResponse>(),
  },
  rollup: {
    path: "/api/indicators/rollup/",
    method: HttpMethod.GET,
    TRes: Type<IndicatorRollupResponse>(),
  },
  radar: {
    path: "/api/indicators/radar/",
    method: HttpMethod.GET,
    TRes: Type<IndicatorRadarResponse>(),
  },
} as const;
