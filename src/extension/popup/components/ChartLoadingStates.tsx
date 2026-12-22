import React from "react";

type Props = {
  error?: string | null;
  loading: boolean;
  hasData: boolean;
};

export const ChartLoadingStates: React.FC<Props> = ({
  error,
  loading,
  hasData,
}) => {
  if (error) {
    return (
      <div data-testid="chart-loading-states-error" className="error">
        {error}
      </div>
    );
  }

  if (loading) {
    return (
      <div data-testid="chart-loading-states-loading" className="loading">
        Loading glucose data...
      </div>
    );
  }

  if (!hasData) {
    return (
      <div data-testid="chart-loading-states-empty" className="loading">
        No glucose data available
      </div>
    );
  }

  return null;
};
