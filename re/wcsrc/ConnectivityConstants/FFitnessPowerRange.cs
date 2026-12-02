namespace ConnectivityConstants;

public struct FFitnessPowerRange
{
	public int minPower;

	public int maxPower;

	public int incrementPower;

	public void ReadFitnessPowerRange(string hex)
	{
		if (hex.Length >= 4)
		{
			minPower = (int)Functions.GetDecimalFromHex(hex.Substring(0, 4));
		}
		if (hex.Length >= 8)
		{
			maxPower = (int)Functions.GetDecimalFromHex(hex.Substring(4, 8));
		}
	}

	public void Clear()
	{
		minPower = 0;
		maxPower = 0;
		incrementPower = 0;
	}
}
