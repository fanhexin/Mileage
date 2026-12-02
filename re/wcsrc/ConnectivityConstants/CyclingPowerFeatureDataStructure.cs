namespace ConnectivityConstants;

public struct CyclingPowerFeatureDataStructure
{
	public bool PedalPowerBalancedSupported;

	public bool AccumulatedTorqueSupported;

	public bool WheelRevolutionDataSupported;

	public bool CrankRevolutionDataSupported;

	public bool ExtremeMagnitudesSupported;

	public bool ExtremeAnglesSupported;

	public bool TopandBottomDeadSpotAnglesSupported;

	public bool AccumulatedEnergySupported;

	public bool OffsetCompensationIndicatorSupported;

	public bool SensorMeasurementContext;

	public bool InstantaneousMeasurementDirectionSupported;

	public bool OffsetCompensationSupported;

	public bool CyclingPowerMeasurementCharacteristicContentMaskingSupported;

	public bool MultipleSensorLocationsSupported;

	public bool CrankLengthAdjustmentSupported;

	public bool ChainLengthAdjustmentSupported;

	public bool ChainWeightAdjustmentSupported;

	public bool SpanLengthAdjustmentSupported;

	public bool FactoryCalibrationDateSupported;

	public bool EnhancedOffsetCompensationSupported;

	public void ReadCyclingPowerFeature(string hex)
	{
		if (hex.Length >= 4)
		{
			string hex2 = hex.Substring(0, 4);
			string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex2, 16));
			if (text.Length >= 1 && text.Substring(0, 1).Equals("1"))
			{
				PedalPowerBalancedSupported = true;
			}
			if (text.Length >= 2 && text.Substring(1, 1).Equals("1"))
			{
				AccumulatedTorqueSupported = true;
			}
			if (text.Length >= 3 && text.Substring(2, 1).Equals("1"))
			{
				WheelRevolutionDataSupported = true;
			}
			if (text.Length >= 4 && text.Substring(3, 1).Equals("1"))
			{
				CrankRevolutionDataSupported = true;
			}
			if (text.Length >= 5 && text.Substring(4, 1).Equals("1"))
			{
				ExtremeMagnitudesSupported = true;
			}
			if (text.Length >= 6 && text.Substring(5, 1).Equals("1"))
			{
				ExtremeAnglesSupported = true;
			}
			if (text.Length >= 7 && text.Substring(6, 1).Equals("1"))
			{
				TopandBottomDeadSpotAnglesSupported = true;
			}
			if (text.Length >= 8 && text.Substring(7, 1).Equals("1"))
			{
				AccumulatedEnergySupported = true;
			}
			if (text.Length >= 9 && text.Substring(8, 1).Equals("1"))
			{
				OffsetCompensationIndicatorSupported = true;
			}
			if (text.Length >= 10 && text.Substring(9, 1).Equals("1"))
			{
				SensorMeasurementContext = true;
			}
			if (text.Length >= 11 && text.Substring(10, 1).Equals("1"))
			{
				InstantaneousMeasurementDirectionSupported = true;
			}
			if (text.Length >= 12 && text.Substring(11, 1).Equals("1"))
			{
				OffsetCompensationSupported = true;
			}
			if (text.Length >= 13 && text.Substring(12, 1).Equals("1"))
			{
				CyclingPowerMeasurementCharacteristicContentMaskingSupported = true;
			}
			if (text.Length >= 14 && text.Substring(13, 1).Equals("1"))
			{
				MultipleSensorLocationsSupported = true;
			}
			if (text.Length >= 15 && text.Substring(14, 1).Equals("1"))
			{
				CrankLengthAdjustmentSupported = true;
			}
			if (text.Length >= 16 && text.Substring(15, 1).Equals("1"))
			{
				ChainLengthAdjustmentSupported = true;
			}
			if (text.Length >= 17 && text.Substring(16, 1).Equals("1"))
			{
				ChainWeightAdjustmentSupported = true;
			}
			if (text.Length >= 18 && text.Substring(17, 1).Equals("1"))
			{
				SpanLengthAdjustmentSupported = true;
			}
			if (text.Length >= 19 && text.Substring(18, 1).Equals("1"))
			{
				FactoryCalibrationDateSupported = true;
			}
			if (text.Length >= 20 && text.Substring(19, 1).Equals("1"))
			{
				EnhancedOffsetCompensationSupported = true;
			}
		}
	}

	public void Clear()
	{
		PedalPowerBalancedSupported = false;
		AccumulatedTorqueSupported = false;
		WheelRevolutionDataSupported = false;
		CrankRevolutionDataSupported = false;
		ExtremeMagnitudesSupported = false;
		ExtremeAnglesSupported = false;
		TopandBottomDeadSpotAnglesSupported = false;
		AccumulatedEnergySupported = false;
		OffsetCompensationIndicatorSupported = false;
		SensorMeasurementContext = false;
		InstantaneousMeasurementDirectionSupported = false;
		OffsetCompensationSupported = false;
		CyclingPowerMeasurementCharacteristicContentMaskingSupported = false;
		MultipleSensorLocationsSupported = false;
		CrankLengthAdjustmentSupported = false;
		ChainLengthAdjustmentSupported = false;
		ChainWeightAdjustmentSupported = false;
		SpanLengthAdjustmentSupported = false;
		FactoryCalibrationDateSupported = false;
		EnhancedOffsetCompensationSupported = false;
	}

	public override string ToString()
	{
		return "PedalPowerBalancedSupported: " + PedalPowerBalancedSupported + ", AccumulatedTorqueSupported: " + AccumulatedTorqueSupported + ", WheelRevolutionDataSupported: " + WheelRevolutionDataSupported + ", CrankRevolutionDataSupported: " + CrankRevolutionDataSupported + ", ExtremeMagnitudesSupported: " + ExtremeMagnitudesSupported + ", ExtremeAnglesSupported: " + ExtremeAnglesSupported + ", TopandBottomDeadSpotAnglesSupported: " + TopandBottomDeadSpotAnglesSupported + ", AccumulatedEnergySupported: " + AccumulatedEnergySupported + ", OffsetCompensationIndicatorSupported: " + OffsetCompensationIndicatorSupported + ", SensorMeasurementContext: " + SensorMeasurementContext + ", InstantaneousMeasurementDirectionSupported: " + InstantaneousMeasurementDirectionSupported + ", OffsetCompensationSupported: " + OffsetCompensationSupported + ", CyclingPowerMeasurementCharacteristicContentMaskingSupported: " + CyclingPowerMeasurementCharacteristicContentMaskingSupported + ", MultipleSensorLocationsSupported: " + MultipleSensorLocationsSupported + ", CrankLengthAdjustmentSupported: " + CrankLengthAdjustmentSupported + ", ChainLengthAdjustmentSupported: " + ChainLengthAdjustmentSupported + ", ChainWeightAdjustmentSupported: " + ChainWeightAdjustmentSupported + ", SpanLengthAdjustmentSupported: " + SpanLengthAdjustmentSupported + ", FactoryCalibrationDateSupported: " + FactoryCalibrationDateSupported + ", EnhancedOffsetCompensationSupported: " + EnhancedOffsetCompensationSupported;
	}
}
