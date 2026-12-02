namespace ConnectivityConstants;

public struct FitnessMachineFeatureDataStructure
{
	public bool AverageSpeedSupported;

	public bool CadenceSupported;

	public bool TotalDistanceSupported;

	public bool InclinationSupported;

	public bool ElevationGainSupported;

	public bool PaceSupported;

	public bool StepCountSupported;

	public bool ResistanceLevelSupported;

	public bool StrideCountSupported;

	public bool ExpendedEnergySupported;

	public bool HeartRateMeasurementSupported;

	public bool MetabolicEquivalentSupported;

	public bool ElapsedTimeSupported;

	public bool RemainingTimeSupported;

	public bool PowerMeasurementSupported;

	public bool ForceonBeltandPowerOutputSupported;

	public bool UserDataRetentionSupported;

	public bool SpeedTargetSettingSupported;

	public bool InclinationTargetSettingSupported;

	public bool ResistanceTargetSettingSupported;

	public bool PowerTargetSettingSupported;

	public bool HeartRateTargetSettingSupported;

	public bool TargetedExpendedEnergyConfigurationSupported;

	public bool TargetedStepNumberConfigurationSupported;

	public bool TargetedStrideNumberConfigurationSupported;

	public bool TargetedDistanceConfigurationSupported;

	public bool TargetedTrainingTimeConfigurationSupported;

	public bool TargetedTimeinTwoHeartRateZonesConfigurationSupported;

	public bool TargetedTimeinThreeHeartRateZonesConfigurationSupported;

	public bool TargetedTimeinFiveHeartRateZonesConfigurationSupported;

	public bool IndoorBikeSimulationParametersSupported;

	public bool WheelCircumferenceConfigurationSupported;

	public bool SpinDownControlSupported;

	public bool TargetedCadenceConfigurationSupported;

	public void ReadIndoorBykeDataFeature(string hex)
	{
		if (hex.Length < 4)
		{
			return;
		}
		string hex2 = hex.Substring(0, 4);
		string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex2, 16));
		if (text.Length >= 1 && text.Substring(0, 1).Equals("1"))
		{
			AverageSpeedSupported = true;
		}
		if (text.Length >= 2 && text.Substring(1, 1).Equals("1"))
		{
			CadenceSupported = true;
		}
		if (text.Length >= 3 && text.Substring(2, 1).Equals("1"))
		{
			TotalDistanceSupported = true;
		}
		if (text.Length >= 4 && text.Substring(3, 1).Equals("1"))
		{
			InclinationSupported = true;
		}
		if (text.Length >= 5 && text.Substring(4, 1).Equals("1"))
		{
			ElevationGainSupported = true;
		}
		if (text.Length >= 6 && text.Substring(5, 1).Equals("1"))
		{
			PaceSupported = true;
		}
		if (text.Length >= 7 && text.Substring(6, 1).Equals("1"))
		{
			StepCountSupported = true;
		}
		if (text.Length >= 8 && text.Substring(7, 1).Equals("1"))
		{
			ResistanceLevelSupported = true;
		}
		if (text.Length >= 9 && text.Substring(8, 1).Equals("1"))
		{
			StrideCountSupported = true;
		}
		if (text.Length >= 10 && text.Substring(9, 1).Equals("1"))
		{
			ExpendedEnergySupported = true;
		}
		if (text.Length >= 11 && text.Substring(10, 1).Equals("1"))
		{
			HeartRateMeasurementSupported = true;
		}
		if (text.Length >= 12 && text.Substring(11, 1).Equals("1"))
		{
			MetabolicEquivalentSupported = true;
		}
		if (text.Length >= 13 && text.Substring(12, 1).Equals("1"))
		{
			ElapsedTimeSupported = true;
		}
		if (text.Length >= 14 && text.Substring(13, 1).Equals("1"))
		{
			RemainingTimeSupported = true;
		}
		if (text.Length >= 15 && text.Substring(14, 1).Equals("1"))
		{
			PowerMeasurementSupported = true;
		}
		if (text.Length >= 16 && text.Substring(15, 1).Equals("1"))
		{
			ForceonBeltandPowerOutputSupported = true;
		}
		if (text.Length >= 17 && text.Substring(16, 1).Equals("1"))
		{
			UserDataRetentionSupported = true;
		}
		if (hex.Length >= 12)
		{
			string hex3 = hex.Substring(8, 4);
			string text2 = Functions.ReverseString(Functions.GetBinaryFromHex(hex3, 32));
			if (text2.Length >= 1 && text2.Substring(0, 1).Equals("1"))
			{
				SpeedTargetSettingSupported = true;
			}
			if (text2.Length >= 2 && text2.Substring(1, 1).Equals("1"))
			{
				InclinationTargetSettingSupported = true;
			}
			if (text2.Length >= 3 && text2.Substring(2, 1).Equals("1"))
			{
				ResistanceTargetSettingSupported = true;
			}
			if (text2.Length >= 4 && text2.Substring(3, 1).Equals("1"))
			{
				PowerTargetSettingSupported = true;
			}
			if (text2.Length >= 5 && text2.Substring(4, 1).Equals("1"))
			{
				HeartRateTargetSettingSupported = true;
			}
			if (text2.Length >= 6 && text2.Substring(5, 1).Equals("1"))
			{
				TargetedExpendedEnergyConfigurationSupported = true;
			}
			if (text2.Length >= 7 && text2.Substring(6, 1).Equals("1"))
			{
				TargetedStepNumberConfigurationSupported = true;
			}
			if (text2.Length >= 8 && text2.Substring(7, 1).Equals("1"))
			{
				TargetedStrideNumberConfigurationSupported = true;
			}
			if (text2.Length >= 9 && text2.Substring(8, 1).Equals("1"))
			{
				TargetedDistanceConfigurationSupported = true;
			}
			if (text2.Length >= 10 && text2.Substring(9, 1).Equals("1"))
			{
				TargetedTrainingTimeConfigurationSupported = true;
			}
			if (text2.Length >= 11 && text2.Substring(10, 1).Equals("1"))
			{
				TargetedTimeinTwoHeartRateZonesConfigurationSupported = true;
			}
			if (text2.Length >= 12 && text2.Substring(11, 1).Equals("1"))
			{
				TargetedTimeinThreeHeartRateZonesConfigurationSupported = true;
			}
			if (text2.Length >= 13 && text2.Substring(12, 1).Equals("1"))
			{
				TargetedTimeinFiveHeartRateZonesConfigurationSupported = true;
			}
			if (text2.Length >= 14 && text2.Substring(13, 1).Equals("1"))
			{
				IndoorBikeSimulationParametersSupported = true;
			}
			if (text2.Length >= 15 && text2.Substring(14, 1).Equals("1"))
			{
				WheelCircumferenceConfigurationSupported = true;
			}
			if (text2.Length >= 16 && text2.Substring(15, 1).Equals("1"))
			{
				SpinDownControlSupported = true;
			}
			if (text2.Length >= 17 && text2.Substring(16, 1).Equals("1"))
			{
				TargetedCadenceConfigurationSupported = true;
			}
		}
	}

	public void Clear()
	{
		AverageSpeedSupported = false;
		CadenceSupported = false;
		TotalDistanceSupported = false;
		InclinationSupported = false;
		ElevationGainSupported = false;
		PaceSupported = false;
		StepCountSupported = false;
		ResistanceLevelSupported = false;
		StrideCountSupported = false;
		ExpendedEnergySupported = false;
		HeartRateMeasurementSupported = false;
		MetabolicEquivalentSupported = false;
		ElapsedTimeSupported = false;
		RemainingTimeSupported = false;
		PowerMeasurementSupported = false;
		ForceonBeltandPowerOutputSupported = false;
		UserDataRetentionSupported = false;
		SpeedTargetSettingSupported = false;
		InclinationTargetSettingSupported = false;
		ResistanceTargetSettingSupported = false;
		PowerTargetSettingSupported = false;
		HeartRateTargetSettingSupported = false;
		TargetedExpendedEnergyConfigurationSupported = false;
		TargetedStepNumberConfigurationSupported = false;
		TargetedStrideNumberConfigurationSupported = false;
		TargetedDistanceConfigurationSupported = false;
		TargetedTrainingTimeConfigurationSupported = false;
		TargetedTimeinTwoHeartRateZonesConfigurationSupported = false;
		TargetedTimeinThreeHeartRateZonesConfigurationSupported = false;
		TargetedTimeinFiveHeartRateZonesConfigurationSupported = false;
		IndoorBikeSimulationParametersSupported = false;
		WheelCircumferenceConfigurationSupported = false;
		SpinDownControlSupported = false;
		TargetedCadenceConfigurationSupported = false;
	}

	public override string ToString()
	{
		return "AverageSpeedSupported: " + AverageSpeedSupported + ", CadenceSupported: " + CadenceSupported + ", TotalDistanceSupported: " + TotalDistanceSupported + ", InclinationSupported: " + InclinationSupported + ", ElevationGainSupported: " + ElevationGainSupported + ", PaceSupported: " + PaceSupported + ", StepCountSupported: " + StepCountSupported + ", ResistanceLevelSupported: " + ResistanceLevelSupported + ", StrideCountSupported: " + StrideCountSupported + ", ExpendedEnergySupported: " + ExpendedEnergySupported + ", HeartRateMeasurementSupported: " + HeartRateMeasurementSupported + ", MetabolicEquivalentSupported: " + MetabolicEquivalentSupported + ", ElapsedTimeSupported: " + ElapsedTimeSupported + ", ElapsedTimeSupported: " + ElapsedTimeSupported + ", RemainingTimeSupported: " + RemainingTimeSupported + ", PowerMeasurementSupported: " + PowerMeasurementSupported + ", ForceonBeltandPowerOutputSupported: " + ForceonBeltandPowerOutputSupported + ", UserDataRetentionSupported: " + UserDataRetentionSupported + ", SpeedTargetSettingSupported: " + SpeedTargetSettingSupported + ", InclinationTargetSettingSupported: " + InclinationTargetSettingSupported + ", ResistanceTargetSettingSupported: " + ResistanceTargetSettingSupported + ", PowerTargetSettingSupported: " + PowerTargetSettingSupported + ", HeartRateTargetSettingSupported: " + HeartRateTargetSettingSupported + ", TargetedExpendedEnergyConfigurationSupported: " + TargetedExpendedEnergyConfigurationSupported + ", TargetedStepNumberConfigurationSupported: " + TargetedStepNumberConfigurationSupported + ", TargetedStrideNumberConfigurationSupported: " + TargetedStrideNumberConfigurationSupported + ", TargetedDistanceConfigurationSupported: " + TargetedDistanceConfigurationSupported + ", TargetedTrainingTimeConfigurationSupported: " + TargetedTrainingTimeConfigurationSupported + ", TargetedTimeinTwoHeartRateZonesConfigurationSupported: " + TargetedTimeinTwoHeartRateZonesConfigurationSupported + ", TargetedTimeinThreeHeartRateZonesConfigurationSupported: " + TargetedTimeinThreeHeartRateZonesConfigurationSupported + ", TargetedTimeinFiveHeartRateZonesConfigurationSupported: " + TargetedTimeinFiveHeartRateZonesConfigurationSupported + ", IndoorBikeSimulationParametersSupported: " + IndoorBikeSimulationParametersSupported + ", WheelCircumferenceConfigurationSupported: " + WheelCircumferenceConfigurationSupported + ", SpinDownControlSupported: " + SpinDownControlSupported + ", TargetedCadenceConfigurationSupported: " + TargetedCadenceConfigurationSupported;
	}
}
