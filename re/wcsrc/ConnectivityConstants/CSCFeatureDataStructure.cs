namespace ConnectivityConstants;

public struct CSCFeatureDataStructure
{
	public bool WheelRevolutionDataSupported;

	public bool CrankRevolutionDataSupported;

	public bool MultipleSensorLocationsSupported;

	public void ReadCSCFeature(string hex)
	{
		if (hex.Length >= 4)
		{
			string hex2 = hex.Substring(0, 4);
			string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex2, 16));
			if (text.Length >= 1 && text.Substring(0, 1).Equals("1"))
			{
				WheelRevolutionDataSupported = true;
			}
			if (text.Length >= 2 && text.Substring(1, 1).Equals("1"))
			{
				CrankRevolutionDataSupported = true;
			}
			if (text.Length >= 3 && text.Substring(2, 1).Equals("1"))
			{
				MultipleSensorLocationsSupported = true;
			}
		}
	}

	public void Clear()
	{
		WheelRevolutionDataSupported = false;
		CrankRevolutionDataSupported = false;
		MultipleSensorLocationsSupported = false;
	}

	public override string ToString()
	{
		return "WheelRevolutionDataSupported: " + WheelRevolutionDataSupported + ", CrankRevolutionDataSupported: " + CrankRevolutionDataSupported + ", MultipleSensorLocationsSupported: " + MultipleSensorLocationsSupported;
	}
}
