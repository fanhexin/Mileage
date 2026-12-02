namespace ConnectivityConstants;

public struct SupportedInclinationRangeDataStructure
{
	public float MinimumInclination;

	public float MaximumInclination;

	public float MinimumIncrement;

	public void ReadSupportedInclinationRange(string hex)
	{
		float num = 0.1f;
		if (hex.Length >= 4)
		{
			string hex2 = hex.Substring(0, 4);
			MinimumInclination = (float)Functions.GetDecimalFromHex(hex2) * num;
		}
		if (hex.Length >= 8)
		{
			string hex3 = hex.Substring(4, 4);
			MaximumInclination = (float)Functions.GetDecimalFromHex(hex3) * num;
		}
		if (hex.Length >= 12)
		{
			string hex4 = hex.Substring(8, 4);
			MinimumIncrement = (float)Functions.GetDecimalFromHex(hex4) * num;
		}
	}

	public void Clear()
	{
		MinimumInclination = 0f;
		MaximumInclination = 0f;
		MinimumIncrement = 0f;
	}
}
