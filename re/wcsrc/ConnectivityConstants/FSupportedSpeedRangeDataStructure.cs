namespace ConnectivityConstants;

public struct FSupportedSpeedRangeDataStructure
{
	public float MinimumSpeed;

	public float MaximumSpeed;

	public float MinimumIncrement;

	public void ReadSupportedSpeedRange(string hex)
	{
		float num = 0.01f;
		if (hex.Length >= 4)
		{
			string hex2 = hex.Substring(0, 4);
			MinimumSpeed = (float)Functions.GetDecimalFromHex(hex2) * num;
		}
		if (hex.Length >= 8)
		{
			string hex3 = hex.Substring(4, 4);
			MaximumSpeed = (float)Functions.GetDecimalFromHex(hex3) * num;
		}
		if (hex.Length >= 12)
		{
			string hex4 = hex.Substring(8, 4);
			MinimumIncrement = (float)Functions.GetDecimalFromHex(hex4) * num;
		}
	}

	public void Clear()
	{
		MinimumSpeed = 0f;
		MaximumSpeed = 0f;
		MinimumIncrement = 0f;
	}
}
