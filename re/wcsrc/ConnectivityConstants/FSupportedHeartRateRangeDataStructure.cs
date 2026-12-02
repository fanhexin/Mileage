namespace ConnectivityConstants;

public struct FSupportedHeartRateRangeDataStructure
{
	public float MinimumHeartRate;

	public float MaximumHeartRate;

	public float MinimumIncrement;

	public void ReadSupportedHeartRateRange(string hex)
	{
		float num = 1f;
		if (hex.Length >= 4)
		{
			string hex2 = hex.Substring(0, 4);
			MinimumHeartRate = (float)Functions.GetDecimalFromHex(hex2) * num;
		}
		if (hex.Length >= 8)
		{
			string hex3 = hex.Substring(4, 4);
			MaximumHeartRate = (float)Functions.GetDecimalFromHex(hex3) * num;
		}
		if (hex.Length >= 12)
		{
			string hex4 = hex.Substring(8, 4);
			MinimumIncrement = (float)Functions.GetDecimalFromHex(hex4) * num;
		}
	}

	public void Clear()
	{
		MinimumHeartRate = 0f;
		MaximumHeartRate = 0f;
		MinimumIncrement = 0f;
	}
}
