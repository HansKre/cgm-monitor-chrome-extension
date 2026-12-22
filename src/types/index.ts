export type GlucoseData = {
  FactoryTimestamp: string;
  Timestamp: string;
  type: number;
  ValueInMgPerDl: number;
  TrendArrow?: number;
  TrendMessage?: string | null;
  MeasurementColor: number;
  GlucoseUnits: number;
  Value: number;
  isHigh: boolean;
  isLow: boolean;
  alarmType?: number;
};

export type ApiResponse = {
  jwtToken: string;
  accountIdHash: string;
  patientId: string;
};

export type AuthStep = {
  type?: string;
  componentName?: string;
};

export type ApiStatusEnvelopeData = {
  redirect?: boolean;
  region?: string;
  step?: AuthStep;
};

export type LoginResponse = {
  status?: number;
  error?: { message?: string };
  data?: {
    authTicket?: { token?: string };
    user?: { id?: string };
    redirect?: boolean;
    region?: string;
    step?: AuthStep;
  };
};

export type ConnectionItem = {
  patientId?: string;
  glucoseMeasurement?: GlucoseData;
  glucoseItem?: GlucoseData;
};

export type ConnectionsResponse = {
  status?: number;
  error?: { message?: string };
  data?: ConnectionItem[] | ApiStatusEnvelopeData;
};

export type GraphResponse = {
  status?: number;
  error?: { message?: string };
  data?: {
    graphData?: GlucoseData[];
    redirect?: boolean;
    region?: string;
    step?: AuthStep;
    connection?: {
      glucoseMeasurement?: GlucoseData;
      glucoseItem?: GlucoseData;
    };
  };
};

export type Theme = "light" | "dark" | "system";
