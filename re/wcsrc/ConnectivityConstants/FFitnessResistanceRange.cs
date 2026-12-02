namespace ConnectivityConstants;

public struct FFitnessResistanceRange
{
	public int minResistance;

	public int maxResistance;

	public int incrementResistance;

	public void ReadFitnessResistanceRange(string hex)
	{
		if (hex.Length >= 4)
		{
			minResistance = (int)((float)Functions.GetDecimalFromHex(hex.Substring(0, 4)) * 0.1f);
		}
		if (hex.Length >= 8)
		{
			maxResistance = (int)((float)Functions.GetDecimalFromHex(hex.Substring(4, 4)) * 0.1f);
		}
		if (hex.Length >= 12)
		{
			incrementResistance = (int)((float)Functions.GetDecimalFromHex(hex.Substring(8, 4)) * 0.1f);
		}
	}

	public void Clear()
	{
		minResistance = 0;
		maxResistance = 0;
		incrementResistance = 0;
	}
}
