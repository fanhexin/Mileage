namespace ConnectivityConstants;

public struct RSCFeatureDataStructure
{
	public bool InstantStrideLengthSupported;

	public bool TotalDistanceMeasurementSupported;

	public bool WalkOrRunStatusSupported;

	public bool CalibrationSupported;

	public bool MultiSupported;

	public void ReadRSCFeature(string hex)
	{
		if (hex.Length >= 4)
		{
			string hex2 = hex.Substring(0, 4);
			string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex2, 16));
			if (text.Length >= 1 && text.Substring(0, 1).Equals("1"))
			{
				InstantStrideLengthSupported = true;
			}
			if (text.Length >= 2 && text.Substring(1, 1).Equals("1"))
			{
				TotalDistanceMeasurementSupported = true;
			}
			if (text.Length >= 3 && text.Substring(2, 1).Equals("1"))
			{
				WalkOrRunStatusSupported = true;
			}
			if (text.Length >= 4 && text.Substring(3, 1).Equals("1"))
			{
				CalibrationSupported = true;
			}
			if (text.Length >= 5 && text.Substring(4, 1).Equals("1"))
			{
				MultiSupported = true;
			}
		}
	}

	public void Clear()
	{
		InstantStrideLengthSupported = false;
		TotalDistanceMeasurementSupported = false;
		WalkOrRunStatusSupported = false;
		CalibrationSupported = false;
		MultiSupported = false;
	}

	public override string ToString()
	{
		return "InstantStrideLengthSupported: " + InstantStrideLengthSupported + ", TotalDistanceMeasurementSupported: " + TotalDistanceMeasurementSupported + ", WalkOrRunStatusSupported: " + WalkOrRunStatusSupported + ", CalibrationSupported: " + CalibrationSupported + ", MultiSupported: " + MultiSupported;
	}
}
